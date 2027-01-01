/*
 * Interactive grating dispersion figure for the RAY-UI documentation.
 *
 * Usage in a Markdown page:   <div class="grating-dispersion"></div>
 * All widgets: English by default, data-lang="de" for German.
 * All widgets: data-orders="2,-1" picks which of the orders −3 … 3 are drawn transparent
 *              (default ±2 with the sign of m; the order m entered is always drawn opaque; "" shows none).
 * Optional start values:      data-n="1200" data-m="1" data-alpha="75"
 *                             data-lambda="500" data-slit="100" data-distance="50"
 *
 * Constant deviation mount:   <div class="grating-cdm"></div>
 * Optional start values:      data-n, data-m, data-dev (2θ in degrees), data-lambda,
 *                             data-slit, data-distance, data-lang
 *
 * SX700 mount (plane premirror + plane grating, constant cff):
 *                             <div class="grating-sx700"></div>
 * Optional start values:      data-n, data-m, data-cff, data-y0 (offset Y0 = 2b in mm),
 *                             data-a1, data-a2, data-a3 (Pimpale calibration angles),
 *                             data-lambda, data-slit, data-distance, data-lang
 *
 * SX700 in the soft X-ray range: <div class="grating-sx700-xray"></div>
 * Optional start values:      as grating-sx700, with data-e (energy in eV, 50–700) instead of data-lambda;
 *                             data-truescale="1" starts without vertical stretch
 *
 * SX700, α and β free:        <div class="grating-sx700-free"></div>
 * Optional start values:      data-alpha, data-beta (as grazing angles unless data-grazing="0",
 *                             then RAY-UI angles to the normal), data-n, data-m, data-y0, data-a1..a3,
 *                             data-slit, data-distance; λ and cff follow from α and β
 *
 * Convention as in RAY-UI (PlaneGrating, RAY.FOR REFRAC): angles to the surface
 * normal, sin(alpha) + sin(beta) = m N lambda, alpha >= 0, beta < 0 on the far
 * side of the normal, zero order beta = -alpha, m > 0 inside order (cff > 1).
 * Axes: y normal, z along the beam, x along the grooves (into the image).
 */
(function () {
  "use strict";

  // eV nm. NIST value (exact since the 2019 SI), as PhysicalConstants::inm2eV in
  // RAY-UI's constants.h, used there when set2NIST is on. RAY-UI's legacy constant
  // inm2eV_RAY_1239842 = 1239.842 differs by 1.3e-8 relative.
  var HC = 1239.841984332003;
  var DEG = Math.PI / 180;

  function wl2rgb(w) {
    var r, g, b;
    if (w < 440) { r = -(w - 440) / 60; g = 0; b = 1; }
    else if (w < 490) { r = 0; g = (w - 440) / 50; b = 1; }
    else if (w < 510) { r = 0; g = 1; b = -(w - 510) / 20; }
    else if (w < 580) { r = (w - 510) / 70; g = 1; b = 0; }
    else if (w < 645) { r = 1; g = -(w - 645) / 65; b = 0; }
    else { r = 1; g = 0; b = 0; }
    var f = w < 420 ? 0.3 + 0.7 * (w - 380) / 40 : (w > 700 ? 0.3 + 0.7 * (780 - w) / 80 : 1);
    function c(v) { return Math.round(255 * Math.max(0, Math.min(1, v * f))); }
    return "rgb(" + c(r) + "," + c(g) + "," + c(b) + ")";
  }


  // other orders, drawn transparent on top of the chosen order m. p.orders holds the chosen
  // |orders| (1..3); they get the sign of m. Each fan covers 380–720 nm and also the
  // wavelengths that land in the visible fan of order m: 380|m|/|k| … 720|m|/|k| nm,
  // UV drawn lavender, IR drawn rose.
  var NEXT_OPACITY = 0.38;
  function otherOrders(p) {
    // p.orders holds signed orders (−3 … 3); the order m itself is drawn opaque, not here
    var am = Math.abs(p.m);
    return (p.orders || []).filter(function (k) { return k !== p.m && k !== 0; }).map(function (k) {
      var f = am ? am / Math.abs(k) : 1;
      return { m2: k, lo: Math.max(100, Math.round(Math.min(380, 380 * f))), hi: Math.min(3000, Math.round(Math.max(720, 720 * f))) };
    });
  }
  function nextColor(w) { return w < 380 ? "#b4a8f0" : w > 720 ? "#e8a0a0" : wl2rgb(w); }
  function wlStep(o) { return Math.max(1, Math.round((o.hi - o.lo) / 400)); }

  // beta in rad for wavelength w (nm), or null where no propagating order exists
  function betaOf(p, w) {
    var s = p.m * p.N * 1e-6 * w - Math.sin(p.alpha * DEG);
    return Math.abs(s) <= 1 ? Math.asin(s) : null;
  }

  // all derived numbers at the reference wavelength
  function compute(p) {
    var lam = p.lambda, b = betaOf(p, lam), r = { beta: b };
    if (b === null || p.m === 0) return r;
    var E = HC / lam;
    r.E = E;
    r.dldb = Math.cos(b) / (p.m * p.N * 1e-6);          // nm / rad
    r.dEdb = -(E / lam) * r.dldb;                         // eV / rad
    r.dbeta = (p.slit * 1e-3) / p.distance;               // rad
    r.dl = Math.abs(r.dldb) * r.dbeta;                    // nm
    r.dE = Math.abs(r.dEdb) * r.dbeta;                    // eV
    r.R = lam / r.dl;
    r.cff = Math.cos(b) / Math.cos(p.alpha * DEG);
    r.Lmin = r.R / (Math.abs(p.m) * p.N);                 // mm, illuminated length for m N L = R
    return r;
  }

  var T = {
    de: {
      white: "weißes Licht", normal: "y (Normale)", zero: "m = 0 (β = −α)",
      grating: "Gitter", lpmm: "Linien/mm", toNormal: "zur Normalen",
      eq: "sin α + sin β = m N λ", sense: "Winkel vom Strahl zur Normalen, positiv: rechtshändig um x (hier im Uhrzeigersinn)",
      N: "Liniendichte N [l/mm]", m: "Ordnung m", alpha: "Einfallswinkel α [°]", lambda: "Wellenlänge λ [nm]",
      slit: "fiktiver Spalt: Breite [µm]", distance: "fiktiver Spalt: Abstand [mm]",
      none: "Bei λ = {l} nm gibt es in dieser Ordnung keinen auslaufenden Strahl (|sin β| > 1).",
      zeroOrder: "In der nullten Ordnung gibt es keine Dispersion.",
      missing: "kein Strahl für λ {r}", overlap: "Am selben Ort: λ = {a} nm (m = {ma}){b}",
      lin: "Linienbreite durch einen fiktiven Spalt senkrecht zum Strahl der gewählten Wellenlänge (nicht im Bild): kollimierter Einfall, keine Quellgröße, keine Abbildungsfehler."
    },
    en: {
      white: "white light", normal: "y (normal)", zero: "m = 0 (β = −α)",
      grating: "Grating", lpmm: "lines/mm", toNormal: "to the normal",
      eq: "sin α + sin β = m N λ", sense: "Angles from the ray to the normal, positive: right-handed about x (clockwise here)",
      N: "Line density N [l/mm]", m: "Order m", alpha: "Incidence angle α [°]", lambda: "Wavelength λ [nm]",
      slit: "fictitious slit: width [µm]", distance: "fictitious slit: distance [mm]",
      none: "At λ = {l} nm this order has no propagating ray (|sin β| > 1).",
      zeroOrder: "The zeroth order has no dispersion.",
      missing: "no ray for λ {r}", overlap: "Same position: λ = {a} nm (m = {ma}){b}",
      lin: "Line width from a fictitious slit normal to the ray of the chosen wavelength (not drawn): collimated incidence, no source size, no aberrations."
    }
  };

  function fmt(v, d) { return v.toFixed(d); }
  // labels at the two ends of a transparent next-order fan
  function makeNextLabels(txt) {
    return function (ends, pos, phiOf, R, m2) {
      [ends[0], ends[ends.length - 1]].forEach(function (e, i) {
        if (i === 1 && ends.length === 1) return;
        var phi = phiOf(e[1]), q = pos(e[1], R * 0.93 + 10), right = phi >= 0;
        txt(q[0], q[1], e[0] + " nm (m = " + m2 + ")", { color: nextColor(e[0]), anchor: right ? "start" : "end", base: "middle", rot: right ? phi - 90 : phi + 90, size: 11, opacity: 0.7 });
      });
    };
  }
  function fmtLoc(v, d, lang) { var s = v.toFixed(d); return lang === "de" ? s.replace(".", ",").replace("-", "−") : s.replace("-", "−"); }

  // Pure: parameters -> SVG markup. Kept free of the DOM so it can be tested.
  function buildSVG(p, lang) {
    var t = T[lang] || T.de;
    var W = 900, H = 610, cx = 450, cy = 480, R = 290;
    var bg = "#14161c", fg = "#c8ccd4";
    var out = [];
    function P(phiDeg, r) { var a = phiDeg * DEG; return [cx + r * Math.sin(a), cy - r * Math.cos(a)]; }
    function txt(x, y, s, o) {
      o = o || {};
      out.push('<text x="' + fmt(x, 1) + '" y="' + fmt(y, 1) + '" fill="' + (o.color || fg) + '"' + (o.opacity ? ' fill-opacity="' + o.opacity + '"' : "") + ' font-size="' + (o.size || 14) +
        '" text-anchor="' + (o.anchor || "start") + '" dominant-baseline="' + (o.base || "alphabetic") + '"' +
        (o.rot !== undefined ? ' transform="rotate(' + fmt(o.rot, 2) + ' ' + fmt(x, 1) + ' ' + fmt(y, 1) + ')"' : "") +
        ' paint-order="stroke" stroke="' + bg + '" stroke-width="4" stroke-linejoin="round">' + s + "</text>");
    }
    function arcPts(phi1, phi2, r) {
      var pts = [], n = 40;
      for (var i = 0; i <= n; i++) { var q = P(phi1 + (phi2 - phi1) * i / n, r); pts.push(fmt(q[0], 1) + "," + fmt(q[1], 1)); }
      return pts.join(" ");
    }
    out.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + " " + H + '" font-family="system-ui, -apple-system, Segoe UI, sans-serif" role="img">');
    out.push("<defs><marker id=\"gd-arr\" viewBox=\"0 0 10 10\" refX=\"8\" refY=\"5\" markerWidth=\"7\" markerHeight=\"7\" orient=\"auto-start-reverse\"><path d=\"M0,0 L10,5 L0,10 z\" fill=\"white\"/></marker>" +
      "<marker id=\"gd-ray\" viewBox=\"0 0 10 10\" refX=\"8\" refY=\"5\" markerWidth=\"5\" markerHeight=\"5\" orient=\"auto\"><path d=\"M0,0 L10,5 L0,10 z\" fill=\"white\"/></marker></defs>");
    out.push('<rect width="' + W + '" height="' + H + '" fill="' + bg + '"/>');

    // spectrum fan (behind everything)
    var missing = [], c = compute(p);
    var nx0 = out.length;
    otherOrders(p).forEach(function (o) {
      var p2 = { N: p.N, m: o.m2, alpha: p.alpha }, ends = [];
      out.push('<g opacity="' + NEXT_OPACITY + '">');
      for (var w2 = o.lo; w2 <= o.hi; w2 += wlStep(o)) {
        var b2 = betaOf(p2, w2); if (b2 === null) continue;
        var q2 = P(-b2 / DEG, R * 0.93);
        out.push('<line x1="' + cx + '" y1="' + cy + '" x2="' + fmt(q2[0], 1) + '" y2="' + fmt(q2[1], 1) + '" stroke="' + nextColor(w2) + '" stroke-width="3"/>');
        ends.push([w2, -b2 / DEG]);
      }
      out.push("</g>");
      ends.forEach(function (e, i) { if (i === 0 || i === ends.length - 1) { var q = P(e[1], R * 0.93); out.push('<line x1="' + cx + '" y1="' + cy + '" x2="' + fmt(q[0], 1) + '" y2="' + fmt(q[1], 1) + '" stroke="white" stroke-width="1.2" stroke-dasharray="6,5" stroke-opacity="0.8"/>'); } });
      if (ends.length) makeNextLabels(txt)(ends, function (phi, r) { return P(phi, r); }, function (phi) { return phi; }, R, p2.m);
    });
    var nxSeg = out.splice(nx0);
    for (var w = 380; w <= 720; w += 1) {
      var b = betaOf(p, w);
      if (b === null) { missing.push(w); continue; }
      var q = P(-b / DEG, R);
      out.push('<line x1="' + cx + '" y1="' + cy + '" x2="' + fmt(q[0], 1) + '" y2="' + fmt(q[1], 1) + '" stroke="' + wl2rgb(w) + '" stroke-width="3" stroke-opacity="0.85"/>');
    }
    out.push.apply(out, nxSeg);   // next order on top, so the overlap shows through
    // outgoing ray at the chosen wavelength, with an arrow
    if (c.beta !== null) {
      var qr = P(-c.beta / DEG, R * 0.98);  // twice the width of the angle arcs
      out.push('<line x1="' + cx + '" y1="' + cy + '" x2="' + fmt(qr[0], 1) + '" y2="' + fmt(qr[1], 1) + '" stroke="white" stroke-width="3" marker-end="url(#gd-ray)"/>');
    }
    // grating
    out.push('<rect x="' + (cx - 240) + '" y="' + cy + '" width="480" height="33" fill="#8a8f99"/>');
    for (var gx = cx - 240; gx < cx + 240; gx += 10) out.push('<line x1="' + gx + '" y1="' + cy + '" x2="' + (gx + 5) + '" y2="' + (cy + 6) + '" stroke="#4b4f57"/>');
    // normal
    out.push('<line x1="' + cx + '" y1="' + cy + '" x2="' + cx + '" y2="' + (cy - R - 20) + '" stroke="' + fg + '" stroke-dasharray="2,3"/>');
    // incoming
    var p0 = P(-p.alpha, R);
    out.push('<line x1="' + fmt(p0[0], 1) + '" y1="' + fmt(p0[1], 1) + '" x2="' + cx + '" y2="' + cy + '" stroke="white" stroke-width="3" marker-end="url(#gd-ray)"/>');
    txt(p0[0] + 4, p0[1] - 12, t.white, { color: "white", size: 15 });
    // zero order
    var z0 = P(p.alpha, R);
    out.push('<line x1="' + cx + '" y1="' + cy + '" x2="' + fmt(z0[0], 1) + '" y2="' + fmt(z0[1], 1) + '" stroke="white" stroke-opacity="0.7" stroke-dasharray="6,4"/>');
    txt(z0[0] + 6, z0[1] + 4, t.zero, { color: "white" });
    // alpha arc: from the ray to the normal
    out.push('<polyline points="' + arcPts(-p.alpha, -1.2, 110) + '" fill="none" stroke="white" stroke-width="1.5" marker-end="url(#gd-arr)"/>');
    var la = P(-p.alpha / 2, 130);
    txt(la[0], la[1], "α", { color: "white", size: 17, anchor: "middle", base: "middle" });
    // wavelength labels
    [400, 500, 600, 700].forEach(function (w) {
      var b = betaOf(p, w); if (b === null) return;
      var phi = -b / DEG, q = P(phi, R + 12);
      var right = phi >= 0;
      txt(q[0], q[1], w + " nm, β = " + fmtLoc(b / DEG, 1, lang) + "°", { color: wl2rgb(w), anchor: right ? "start" : "end", base: "middle", rot: right ? phi - 90 : phi + 90 });
    });
    // beta arc at the reference wavelength
    if (c.beta !== null && Math.abs(c.beta / DEG) > 1.5) {
      var phb = -c.beta / DEG;
      out.push('<polyline points="' + arcPts(phb, phb > 0 ? 1.2 : -1.2, 150) + '" fill="none" stroke="white" stroke-width="1.5" marker-end="url(#gd-arr)"/>');
      var lb = P(phb + (phb > 0 ? 7 : -7), 158);
      txt(lb[0], lb[1], "β", { color: "white", size: 17, anchor: "middle", base: "middle" });
    }
    // axes glyph, bottom left
    var ox = 70, oy = 570;
    out.push('<line x1="' + ox + '" y1="' + oy + '" x2="' + (ox + 45) + '" y2="' + oy + '" stroke="' + fg + '" marker-end="url(#gd-arr)"/>');
    out.push('<line x1="' + ox + '" y1="' + oy + '" x2="' + ox + '" y2="' + (oy - 45) + '" stroke="' + fg + '" marker-end="url(#gd-arr)"/>');
    out.push('<circle cx="' + ox + '" cy="' + oy + '" r="7" fill="none" stroke="' + fg + '"/><path d="M' + (ox - 5) + "," + (oy - 5) + " L" + (ox + 5) + "," + (oy + 5) + " M" + (ox - 5) + "," + (oy + 5) + " L" + (ox + 5) + "," + (oy - 5) + '" stroke="' + fg + '"/>');
    txt(ox + 52, oy + 5, "z"); txt(ox - 14, oy + 5, "x", { anchor: "end" }); txt(ox, oy - 52, t.normal, { anchor: "middle" });
    // footer
    if (missing.length) {
      var rng = missing[0] + "–" + missing[missing.length - 1] + " nm";
      if (missing.length > 1 && missing[missing.length - 1] - missing[0] + 1 !== missing.length) rng = "380–720 nm (" + missing.length + " nm)";
      txt(W - 16, H - 16, t.missing.replace("{r}", rng), { anchor: "end", color: "#e8a0a0" });
    }
    out.push("</svg>");
    return out.join("");
  }

  // rows for the transparent orders shown: same exit direction β, so λk = λ m / k. With the same
  // fictitious slit Δβ, Δλk = Δλ |m| / |k| and λk/Δλk = (sin α + sin β)/(cos β Δβ) is the same for all k.
  function orderRows(p, c, L, de) {
    var lam = p.lambda;
    // only orders of the same sign meet order m in the same direction β (λk = λ m / k > 0)
    return otherOrders(p).filter(function (o) { return p.m !== 0 && o.m2 * p.m > 0; }).map(function (o) {
      var k = o.m2, lk = lam * p.m / k, Ek = HC / lk, dlk = c.dl * Math.abs(p.m / k), dEk = Ek / c.R;
      return [(de ? "Ordnung m = " : "order m = ") + k + (de ? ", gleiches β (selbe Stellung)" : ", same β (same setting)"),
        L(lk, lk < 20 ? 4 : 1) + " nm = " + L(Ek, Ek > 20 ? 1 : 3) + " eV,  Δλ = " + L(dlk, dlk < 0.01 ? 5 : 3) + " nm,  ΔE = " + L(dEk * 1e3, 2) + " meV,  λ/Δλ = " + L(c.R, 0)];
    });
  }

  // rows for the transparent orders, driven to the same wavelength λ as order m: the mount sets new
  // angles for order k (fixed α, fixed 2θ or fixed cff), the fictitious slit stays the same.
  function sameLambdaRows(p, L, de, kind) {
    return otherOrders(p).map(function (o) {
      var q = {}; Object.keys(p).forEach(function (k) { q[k] = p[k]; }); q.m = o.m2;
      var lab = (de ? "Ordnung m = " : "order m = ") + o.m2 + (de ? ", gleiche λ" : ", same λ"), ang, r;
      if (kind === "plain") {
        r = compute(q); if (r.beta === null || r.beta === undefined || o.m2 === 0) return [lab, de ? "nicht erreichbar (|sin β| > 1)" : "not reachable (|sin β| > 1)"];
        ang = "β = " + L(r.beta / DEG, 2) + "°";
      } else if (kind === "cdm") {
        r = computeCDM(q); if (!r.ok) return [lab, de ? "bei diesem 2θ nicht erreichbar" : "not reachable at this 2θ"];
        ang = "α = " + L(r.g.alpha / DEG, 2) + "°, β = " + L(r.g.beta / DEG, 2) + "°, ψ = " + L(r.g.psi / DEG, 2) + "°";
      } else {
        r = computeSX(q); if (!r.ok) return [lab, de ? "bei diesem cff nicht erreichbar" : "not reachable at this cff"];
        ang = "α = " + L(r.g.alpha / DEG, 3) + "°, β = " + L(r.g.beta / DEG, 3) + "°, θM = " + L(r.g.thM / DEG, 3) + "°";
      }
      return [lab, ang + ",  Δλ = " + L(r.dl, r.dl < 0.01 ? 5 : 3) + " nm,  ΔE = " + L(r.dE * 1e3, 2) + " meV,  λ/Δλ = " + L(r.R, 0)];
    });
  }

  function resultsHTML(p, lang) {
    var t = T[lang] || T.de, c = compute(p), L = function (v, d) { return fmtLoc(v, d, lang); };
    if (c.beta === null) return "<p>" + t.none.replace("{l}", p.lambda) + "</p>";
    var rows = [[lang === "de" ? "Einstellung" : "setting", "N = " + p.N + " " + t.lpmm + ", m = " + p.m + ", α = " + L(p.alpha, 1) + "° " + t.toNormal], ["E (" + p.lambda + " nm)", L(HC / p.lambda, 4) + " eV"], ["β (" + p.lambda + " nm)", L(c.beta / DEG, 2) + "°  (RAY-UI grazingBeta = 90° + β = " + L(90 + c.beta / DEG, 2) + "°)"]];
    if (p.m === 0) return table(rows) + "<p>" + t.zeroOrder + "</p>";
    rows.push(["cff = cos β / cos α", L(c.cff, 3)]);
    rows.push(["dλ/dβ", L(c.dldb * 1e-3, 4) + " nm/mrad"]);
    rows.push(["dE/dβ", L(c.dEdb, 3) + " meV/mrad  =  " + L(c.dEdb * DEG, 4) + " eV/°"]);
    rows.push(["Δβ = " + (lang === "de" ? "Breite/Abstand (fiktiver Spalt)" : "width/distance (fictitious slit)"), L(c.dbeta * 1e3, 3) + " mrad"]);
    rows.push(["Δλ", L(c.dl, 3) + " nm"]);
    rows.push(["ΔE", L(c.dE * 1e3, 2) + " meV"]);
    rows.push(["λ/Δλ = E/ΔE", L(c.R, 0)]);
    rows.push([lang === "de" ? "beleuchtete Länge für m N L = λ/Δλ" : "illuminated length for m N L = λ/Δλ", L(c.Lmin, 3) + " mm"]);
    var orw = orderRows(p, c, L, lang === "de");
    if (orw.length) rows.push.apply(rows, orw);
    else {
      var ov = [];
      [p.m - 1, p.m + 1, p.m + 2].sort(function (a, b) { return Math.abs(a) - Math.abs(b); }).forEach(function (mm) {
        if (mm === 0 || mm === p.m || Math.sign(mm) !== Math.sign(p.m)) return;
        var lo = p.lambda * p.m / mm;
        ov.push(L(lo, 1) + " nm = " + L(HC / lo, 3) + " eV (m = " + mm + ")");
      });
      if (ov.length) rows.push([lang === "de" ? "gleicher Winkel β, andere Ordnung" : "same β, other order", ov.join(", ")]);
    }
    rows.push.apply(rows, sameLambdaRows(p, L, lang === "de", "plain"));
    return table(rows) + '<p class="gd-note">' + t.lin + "</p>";
    function table(r) {
      return "<table><tbody>" + r.map(function (x) { return "<tr><td>" + x[0] + "</td><td>" + x[1] + "</td></tr>"; }).join("") + "</tbody></table>";
    }
  }


  // ---------------------------------------------------------------------------
  // Constant deviation mount, as PlaneGrating EM_DEVIATION:
  //   2θ = α − β fixed,  β = asin(m N λ / (2 cos θ)) − θ,  α = 2θ + β
  // so the grating turns by ψ = (α + β)/2 = asin(m N λ / (2 cos θ)) from the
  // bisector of the fixed incoming and outgoing directions.
  function cdmAngles(p, w) {
    var th = p.dev / 2 * DEG, a = p.m * p.N * 1e-6 * w / (2 * Math.cos(th));
    if (Math.abs(a) > 1) return null;
    var psi = Math.asin(a), beta = psi - th, alpha = psi + th;
    if (alpha >= Math.PI / 2 || beta <= -Math.PI / 2) return null;   // ray behind the grating surface
    return { psi: psi, alpha: alpha, beta: beta, th: th };
  }

  function computeCDM(p) {
    var g = cdmAngles(p, p.lambda);
    if (!g) return { ok: false };
    var r = { ok: true, g: g, E: HC / p.lambda };
    if (p.m === 0) return r;
    r.dldb = Math.cos(g.beta) / (p.m * p.N * 1e-6);                 // nm/rad, at a fixed grating
    r.dEdb = -(r.E / p.lambda) * r.dldb;
    r.dldpsi = 2 * Math.cos(g.th) * Math.cos(g.psi) / (p.m * p.N * 1e-6); // nm/rad of grating rotation
    r.dEdpsi = -(r.E / p.lambda) * r.dldpsi;
    r.dbeta = (p.slit * 1e-3) / p.distance;
    r.dl = Math.abs(r.dldb) * r.dbeta;
    r.dE = Math.abs(r.dEdb) * r.dbeta;
    r.R = p.lambda / r.dl;
    r.cff = Math.cos(g.beta) / Math.cos(g.alpha);
    // wavelength range this deviation can reach in this order (incidence and exit in front of the grating)
    var lo = null, hi = null;
    for (var w = 1; w <= 5000; w += 1) { if (cdmAngles(p, w)) { if (lo === null) lo = w; hi = w; } }
    r.range = lo === null ? null : [lo, hi];
    return r;
  }

  function buildCDM(p, lang) {
    var t = T[lang] || T.de, c = computeCDM(p);
    var W = 900, H = 610, cx = 450, cy = 445, R = 290;
    var bg = "#14161c", fg = "#c8ccd4", out = [];
    function P(phiDeg, r) { var a = phiDeg * DEG; return [cx + r * Math.sin(a), cy - r * Math.cos(a)]; }
    function L(x1, y1, x2, y2, attr) { out.push('<line x1="' + fmt(x1, 1) + '" y1="' + fmt(y1, 1) + '" x2="' + fmt(x2, 1) + '" y2="' + fmt(y2, 1) + '" ' + attr + "/>"); }
    function txt(x, y, s, o) {
      o = o || {};
      out.push('<text x="' + fmt(x, 1) + '" y="' + fmt(y, 1) + '" fill="' + (o.color || fg) + '"' + (o.opacity ? ' fill-opacity="' + o.opacity + '"' : "") + ' font-size="' + (o.size || 14) +
        '" text-anchor="' + (o.anchor || "start") + '" dominant-baseline="' + (o.base || "alphabetic") + '"' +
        (o.rot !== undefined ? ' transform="rotate(' + fmt(o.rot, 2) + ' ' + fmt(x, 1) + ' ' + fmt(y, 1) + ')"' : "") +
        ' paint-order="stroke" stroke="' + bg + '" stroke-width="4" stroke-linejoin="round">' + s + "</text>");
    }
    function arc(phi1, phi2, r, arrow) {
      var pts = [];
      for (var i = 0; i <= 40; i++) { var q = P(phi1 + (phi2 - phi1) * i / 40, r); pts.push(fmt(q[0], 1) + "," + fmt(q[1], 1)); }
      out.push('<polyline points="' + pts.join(" ") + '" fill="none" stroke="white" stroke-width="1.5"' + (arrow ? ' marker-end="url(#gc-arr)"' : "") + "/>");
    }
    out.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + " " + H + '" font-family="system-ui, -apple-system, Segoe UI, sans-serif" role="img">');
    out.push('<defs><marker id="gc-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="white"/></marker>' +
      '<marker id="gc-ray" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="white"/></marker></defs>');
    out.push('<rect width="' + W + '" height="' + H + '" fill="' + bg + '"/>');
    var th = p.dev / 2;
    // fixed directions: source side at −θ, exit at +θ from the bisector (vertical)
    var src = P(-th, R), ex = P(th, R * 0.98);
    L(cx, cy, cx, cy - R - 20, 'stroke="' + fg + '" stroke-dasharray="1,4"');
    txt(cx, cy - R - 28, lang === "de" ? "Winkelhalbierende (fest)" : "bisector (fixed)", { anchor: "middle", size: 12 });
    if (c.ok) {
      var g = c.g, psi = g.psi / DEG, sa = Math.sin(g.alpha);
      var nx0 = out.length;
      otherOrders(p).forEach(function (o) {
        var m2 = o.m2, ends = [];
        out.push('<g opacity="' + NEXT_OPACITY + '">');
        for (var w2 = o.lo; w2 <= o.hi; w2 += wlStep(o)) {
          var t2 = m2 * p.N * 1e-6 * w2 - sa; if (Math.abs(t2) > 1) continue;
          var ph2 = psi - Math.asin(t2) / DEG, q2 = P(ph2, R * 0.93);
          L(cx, cy, q2[0], q2[1], 'stroke="' + nextColor(w2) + '" stroke-width="3"');
          ends.push([w2, ph2]);
        }
        out.push("</g>");
        ends.forEach(function (e, i) { if (i === 0 || i === ends.length - 1) { var q = P(e[1], R * 0.93); L(cx, cy, q[0], q[1], 'stroke="white" stroke-width="1.2" stroke-dasharray="6,5" stroke-opacity="0.8"'); } });
        if (ends.length) makeNextLabels(txt)(ends, function (phi, r) { return P(phi, r); }, function (phi) { return phi; }, R, m2);
      });
      // other wavelengths leave this grating orientation in their own direction (dim)
      var nxSeg = out.splice(nx0);
      for (var w = 380; w <= 720; w += 1) {
        var s2 = p.m * p.N * 1e-6 * w - sa; if (Math.abs(s2) > 1) continue;
        var phi = psi - Math.asin(s2) / DEG, q = P(phi, R);
        L(cx, cy, q[0], q[1], 'stroke="' + wl2rgb(w) + '" stroke-width="3" stroke-opacity="0.55"');
      }
      out.push.apply(out, nxSeg);   // next order on top, so the overlap shows through
      [400, 500, 600, 700].forEach(function (w) {
        var s2 = p.m * p.N * 1e-6 * w - sa; if (Math.abs(s2) > 1) return;
        var phi = psi - Math.asin(s2) / DEG, q = P(phi, R + 12), right = phi >= 0;
        txt(q[0], q[1], w + " nm", { color: wl2rgb(w), anchor: right ? "start" : "end", base: "middle", rot: right ? phi - 90 : phi + 90, size: 12 });
      });
      // grating, turned by ψ
      out.push('<g transform="rotate(' + fmt(psi, 3) + " " + cx + " " + cy + ')"><rect x="' + (cx - 200) + '" y="' + cy + '" width="400" height="33" fill="#8a8f99"/>');
      for (var gx = cx - 200; gx < cx + 200; gx += 10) out.push('<line x1="' + gx + '" y1="' + cy + '" x2="' + (gx + 5) + '" y2="' + (cy + 6) + '" stroke="#4b4f57"/>');
      out.push("</g>");
      // normal
      var nq = P(psi, R * 0.8);
      L(cx, cy, nq[0], nq[1], 'stroke="' + fg + '" stroke-dasharray="2,3"');
      var nl = P(psi, R * 0.8 + 14);
      txt(nl[0], nl[1], lang === "de" ? "Normale" : "normal", { anchor: "middle", size: 12 });
      // angles: ψ (bisector → normal), α (ray → normal), β (ray → normal)
      arc(0, psi, 205, true);
      var lp = P(psi / 2, 222); txt(lp[0], lp[1], "ψ", { color: "white", size: 17, anchor: "middle", base: "middle" });
      arc(-th, psi - Math.sign(psi + th) * 1.2, 105, true);
      var la = P((psi - th) / 2, 124); txt(la[0], la[1], "α", { color: "white", size: 17, anchor: "middle", base: "middle" });
      if (Math.abs(g.beta / DEG) > 1.5) {
        arc(th, psi + Math.sign(th - psi) * 1.2, 145, true);
        var lb = P((psi + th) / 2, 163); txt(lb[0], lb[1], "β", { color: "white", size: 17, anchor: "middle", base: "middle" });
      }
    } else {
      out.push('<rect x="' + (cx - 130) + '" y="' + cy + '" width="260" height="33" fill="#5a5f69"/>');
    }
    // deviation 2θ between the fixed rays
    arc(-th, th, 60, false);
    txt(cx, cy - 72, "2θ = " + fmtLoc(p.dev, 1, lang) + "°", { color: "white", anchor: "middle", size: 13 });
    // fixed incoming and outgoing rays, drawn last
    L(src[0], src[1], cx, cy, 'stroke="white" stroke-width="3" marker-end="url(#gc-ray)"');
    txt(src[0] + 4, src[1] - 12, t.white, { color: "white", size: 15 });
    L(cx, cy, ex[0], ex[1], 'stroke="white" stroke-width="3" marker-end="url(#gc-ray)"');
    var el = P(th, R + 80), far = el[0] + 190 > W;
    txt(far ? W - 12 : el[0], el[1], (lang === "de" ? "Austritt (fest): " : "exit (fixed): ") + fmtLoc(p.lambda, 0, lang) + " nm", { color: "white", anchor: far ? "end" : "start", base: "middle" });
    // axes glyph and footer
    var ox = 70, oy = 570;
    L(ox, oy, ox + 45, oy, 'stroke="' + fg + '" marker-end="url(#gc-arr)"');
    L(ox, oy, ox, oy - 45, 'stroke="' + fg + '" marker-end="url(#gc-arr)"');
    out.push('<circle cx="' + ox + '" cy="' + oy + '" r="7" fill="none" stroke="' + fg + '"/><path d="M' + (ox - 5) + "," + (oy - 5) + " L" + (ox + 5) + "," + (oy + 5) + " M" + (ox - 5) + "," + (oy + 5) + " L" + (ox + 5) + "," + (oy - 5) + '" stroke="' + fg + '"/>');
    txt(ox + 52, oy + 5, "z"); txt(ox - 14, oy + 5, "x", { anchor: "end" }); txt(ox, oy - 52, lang === "de" ? "Laborsystem" : "lab frame", { anchor: "middle" });
    if (!c.ok) txt(W - 16, 26, lang === "de" ? "Bei dieser Ablenkung gibt es für " + p.lambda + " nm in Ordnung " + p.m + " keine Lösung." : "No solution for " + p.lambda + " nm in order " + p.m + " at this deviation.", { anchor: "end", color: "#e8a0a0" });
    out.push("</svg>");
    return out.join("");
  }

  function resultsCDM(p, lang) {
    var c = computeCDM(p), L = function (v, d) { return fmtLoc(v, d, lang); }, de = lang === "de";
    var rows = [];
    if (!c.ok) return "<p>" + (de ? "Keine Lösung: |m N λ / (2 cos θ)| > 1, oder ein Strahl läge hinter der Gitteroberfläche." : "No solution: |m N λ / (2 cos θ)| > 1, or a ray would lie behind the grating surface.") + "</p>";
    var g = c.g;
    rows.push([de ? "Einstellung" : "setting", "N = " + p.N + (de ? " Linien/mm" : " lines/mm") + ", m = " + p.m + ", 2θ = α − β = " + L(p.dev, 1) + "° " + (de ? "(fest)" : "(fixed)")]);
    rows.push([de ? "Beziehungen" : "relations", "β = asin(m N λ / (2 cos θ)) − θ,  α = 2θ + β,  ψ = (α + β)/2"]);
    rows.push(["E (" + p.lambda + " nm)", L(c.E, 4) + " eV"]);
    rows.push(["α", L(g.alpha / DEG, 3) + "°  (grazingAlpha = " + L(90 - g.alpha / DEG, 3) + "°)"]);
    rows.push(["β", L(g.beta / DEG, 3) + "°  (grazingBeta = " + L(90 + g.beta / DEG, 3) + "°)"]);
    rows.push([de ? "ψ = (α + β)/2, Drehung des Gitters" : "ψ = (α + β)/2, grating rotation", L(g.psi / DEG, 3) + "°"]);
    if (p.m === 0) return table(rows);
    rows.push(["cff = cos β / cos α", L(c.cff, 3)]);
    rows.push([de ? "dλ/dψ (Scan durch Drehen)" : "dλ/dψ (scan by rotation)", L(c.dldpsi * 1e-3, 4) + " nm/mrad"]);
    rows.push([de ? "dE/dψ" : "dE/dψ", L(c.dEdpsi, 3) + " meV/mrad"]);
    rows.push([de ? "dλ/dβ (festes Gitter)" : "dλ/dβ (fixed grating)", L(c.dldb * 1e-3, 4) + " nm/mrad"]);
    rows.push(["Δβ = " + (de ? "Breite/Abstand (fiktiver Spalt)" : "width/distance (fictitious slit)"), L(c.dbeta * 1e3, 3) + " mrad"]);
    rows.push(["Δλ / ΔE", L(c.dl, 3) + " nm / " + L(c.dE * 1e3, 2) + " meV"]);
    rows.push(["λ/Δλ = E/ΔE", L(c.R, 0)]);
    if (c.range) rows.push([de ? "erreichbarer Bereich bei diesem 2θ und m" : "reachable range at this 2θ and m", (c.range[0] <= 1 ? "λ ≤ " + c.range[1] : c.range[0] + "–" + c.range[1]) + " nm"]);
    var orw = orderRows(p, c, L, de);
    if (orw.length) rows.push.apply(rows, orw);
    else {
      var ov = [];
      [p.m - 1, p.m + 1, p.m + 2].sort(function (a, b) { return Math.abs(a) - Math.abs(b); }).forEach(function (mm) {
        if (mm === 0 || mm === p.m || Math.sign(mm) !== Math.sign(p.m)) return;
        var lo = p.lambda * p.m / mm; ov.push(L(lo, 1) + " nm = " + L(HC / lo, 3) + " eV (m = " + mm + ")");
      });
      if (ov.length) rows.push([de ? "ebenfalls im Austritt, andere Ordnung" : "also at the exit, other order", ov.join(", ")]);
    }
    rows.push.apply(rows, sameLambdaRows(p, L, de, "cdm"));
    return table(rows) + '<p class="gd-note">' + (de ? "Ein- und Austrittsrichtung sind fest, das Gitter dreht sich um ψ. Spalt wie oben fiktiv, senkrecht zum Austrittsstrahl." : "Incoming and exit directions are fixed, the grating turns by ψ. Slit fictitious as above, normal to the exit ray.") + "</p>";
    function table(r) { return "<table><tbody>" + r.map(function (x) { return "<tr><td>" + x[0] + "</td><td>" + x[1] + "</td></tr>"; }).join("") + "</tbody></table>"; }
  }


  // ---------------------------------------------------------------------------
  // SX700 mount (EM_CFF_WITH_PREMIRROR, SM_SX700). α, β as RAY.FOR PGMFOC:
  //   sin α + sin β = m N λ,  cos β = cff cos α
  //   sin α = (A − sqrt(cff² A² + Q²)) / Q,  A = m N λ,  Q = 1 − cff²
  // Premirror grazing angle as MonochromatorPremirror::calcPremirrorAlpha with ψ0 = 0:
  //   θM = 90° − (α − β)/2
  function sxAngles(p, w) {
    var A = p.m * p.N * 1e-6 * w, c = p.cff, best = null;
    // zero order (as RAY-UI: cff = 1 sets m = 0 and keeps the last α, β = −α): mirror reflection, no dispersion
    if (p.m === 0 || Math.abs(c - 1) < 1e-12) {
      var a0 = p.alpha0;
      if (!(a0 > 0 && a0 < Math.PI / 2)) return null;
      return { alpha: a0, beta: -a0, thM: Math.PI / 2 - a0, zero: true };
    }
    if (!(c > 0)) return null;
    var Q = 1 - c * c, D = Math.sqrt(c * c * A * A + Q * Q);
    [(A - D) / Q, (A + D) / Q].forEach(function (sa) {
      if (best || !(sa >= 0 && sa < 1)) return;
      var sb = A - sa; if (Math.abs(sb) > 1) return;
      var al = Math.asin(sa), be = Math.asin(sb);
      if (Math.abs(Math.cos(be) - c * Math.cos(al)) > 1e-9) return;
      best = { alpha: al, beta: be };
    });
    if (!best) return null;
    var dev = best.alpha - best.beta;                       // α − β (rad)
    best.thM = Math.PI / 2 - dev / 2;                       // premirror grazing angle
    if (!(best.thM > 0 && best.thM < Math.PI / 2)) return null;
    return best;
  }

  // Premirror mount after Pimpale et al., Appl. Opt. 30, 1591 (1991), as RAY-UI's
  // MonochromatorPremirror::calcPimpale: the mirror turns about a fixed axis C. R is
  // the distance from C to the mirror surface, H the height of C above the incoming
  // ray, X0−L its distance upstream of the grating pole. They are chosen so that the
  // ray hits the grating pole exactly at the three calibration angles α1, α2, α3.
  function pimpale(b, a1d, a2d, a3d) {
    var a1 = Math.tan(a1d * DEG), a2 = Math.tan(a2d * DEG), a3 = Math.tan(a3d * DEG);
    var s1 = Math.sqrt(1 + a1 * a1), s2 = Math.sqrt(1 + a2 * a2), s3 = Math.sqrt(1 + a3 * a3);
    var D = (s1 - s2) * a3 + a1 * (s2 - s3) + a2 * (-s1 + s3);
    if (!isFinite(D) || Math.abs(D) < 1e-15) return null;
    var R = -(a1 - a2) * (a1 - a3) * (a2 - a3) * b / D;
    var X0mL = ((-s1 + s2) * a3 * a3 + a2 * a2 * (s1 - s3) + a1 * a1 * (-s2 + s3)) * b / D;
    var H = (a1 * a1 * s2 * a3 + (s1 - s2) * a3 - a1 * (-s2 + s2 * a3 * a3 + s3) + a2 * a2 * (-(s1 * a3) + a1 * s3) +
      a2 * (-s1 + s1 * a3 * a3 + s3 - a1 * a1 * s3)) * b / D;
    return { R: R, X0mL: X0mL, H: H };
  }

  function computeSX(p) {
    var g = sxAngles(p, p.lambda);
    if (!g) return { ok: false };
    var r = { ok: true, g: g, E: HC / p.lambda }, b = p.y0 / 2, t = g.thM;
    var pm = pimpale(b, p.a1, p.a2, p.a3);
    r.pm = pm;
    if (pm) {
      // as calcDistancePremirror and calcPremirrorHit (premirrorShiftZ = 0)
      r.Dx = -pm.X0mL - (pm.H - pm.R * Math.cos(t)) / Math.tan(t) + pm.R * Math.sin(t);
      r.Lpg = Math.sqrt(r.Dx * r.Dx + p.y0 * p.y0);
      r.hit = -(pm.H - pm.R * Math.cos(t)) / Math.sin(t);
      r.miss = -r.Dx - p.y0 / Math.tan(2 * t);          // along the beam: + means the ray lands downstream of the pole
    }
    r.Lideal = p.y0 / Math.sin(2 * t);
    if (g.zero) { r.zero = true; return r; }
    r.dldb = Math.cos(g.beta) / (p.m * p.N * 1e-6);
    r.dEdb = -(r.E / p.lambda) * r.dldb;
    r.dbeta = (p.slit * 1e-3) / p.distance;
    r.dl = Math.abs(r.dldb) * r.dbeta; r.dE = Math.abs(r.dEdb) * r.dbeta; r.R = p.lambda / r.dl;
    var lo = null, hi = null;
    for (var w = 1; w <= 5000; w += 1) { if (sxAngles(p, w)) { if (lo === null) lo = w; hi = w; } }
    r.range = lo === null ? null : [lo, hi];
    return r;
  }

  // Geometry (lab frame, y up): incoming ray along y = 0 towards +z, premirror below it
  // reflecting upwards, grating pole G at (0, Y0) facing down (turned by 180°), exit ray
  // horizontal at height Y0. Rotation axis C at (−(X0−L), H).
  function buildSX(p, lang) {
    var t = T[lang] || T.de, de = lang === "de", c = computeSX(p);
    var W = 900, H = 560, bg = "#14161c", fg = "#c8ccd4", out = [];
    var sc = 1, ox0 = 0, oy0 = 0;
    function Q(x, y) { return [ox0 + x * sc, oy0 - y * sc]; }
    function D(a, r, o) { o = o || [0, 0]; return [o[0] + r * Math.cos(a * DEG), o[1] + r * Math.sin(a * DEG)]; }
    function Lm(a, b, attr) { var A = Q(a[0], a[1]), B = Q(b[0], b[1]); out.push('<line x1="' + fmt(A[0], 1) + '" y1="' + fmt(A[1], 1) + '" x2="' + fmt(B[0], 1) + '" y2="' + fmt(B[1], 1) + '" ' + attr + "/>"); }
    function Lp(A, B, attr) { out.push('<line x1="' + fmt(A[0], 1) + '" y1="' + fmt(A[1], 1) + '" x2="' + fmt(B[0], 1) + '" y2="' + fmt(B[1], 1) + '" ' + attr + "/>"); }
    function txtP(x, y, s, o) {
      o = o || {};
      out.push('<text x="' + fmt(x, 1) + '" y="' + fmt(y, 1) + '" fill="' + (o.color || fg) + '"' + (o.opacity ? ' fill-opacity="' + o.opacity + '"' : "") + ' font-size="' + (o.size || 14) +
        '" text-anchor="' + (o.anchor || "start") + '" dominant-baseline="' + (o.base || "alphabetic") + '"' +
        (o.rot !== undefined ? ' transform="rotate(' + fmt(o.rot, 2) + ' ' + fmt(x, 1) + ' ' + fmt(y, 1) + ')"' : "") +
        ' paint-order="stroke" stroke="' + bg + '" stroke-width="4" stroke-linejoin="round">' + s + "</text>");
    }
    function arcP(o, a1, a2, r, arrow) {          // o in px, angles in lab degrees (ccw), r in px
      var pts = [];
      for (var i = 0; i <= 40; i++) { var a = (a1 + (a2 - a1) * i / 40) * DEG; pts.push(fmt(o[0] + r * Math.cos(a), 1) + "," + fmt(o[1] - r * Math.sin(a), 1)); }
      out.push('<polyline points="' + pts.join(" ") + '" fill="none" stroke="white" stroke-width="1.5"' + (arrow ? ' marker-end="url(#gs-arr)"' : "") + "/>");
    }
    function shortArc(o, from, to, r) {            // from a ray direction to the normal, the short way, arrow at the normal
      var d = ((to - from + 540) % 360) - 180;
      arcP(o, from, from + d - Math.sign(d) * 1.5, r, true);
      return from + d / 2;
    }
    function plateP(o, ang, len, thick, bodySide) { // o in px, surface at lab angle ang, body on the side bodySide (+1 left of u, −1 right)
      var u = [Math.cos(ang * DEG), -Math.sin(ang * DEG)], n = [u[1] * bodySide, -u[0] * bodySide];
      var p1 = [o[0] - u[0] * len / 2, o[1] - u[1] * len / 2], p2 = [o[0] + u[0] * len / 2, o[1] + u[1] * len / 2];
      var pts = [p1, p2, [p2[0] + n[0] * thick, p2[1] + n[1] * thick], [p1[0] + n[0] * thick, p1[1] + n[1] * thick]];
      out.push('<polygon points="' + pts.map(function (q) { return fmt(q[0], 1) + "," + fmt(q[1], 1); }).join(" ") + '" fill="#8a8f99"/>');
    }
    out.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + " " + H + '" font-family="system-ui, -apple-system, Segoe UI, sans-serif" role="img">');
    out.push('<defs><marker id="gs-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="white"/></marker>' +
      '<marker id="gs-ray" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="white"/></marker></defs>');
    out.push('<rect width="' + W + '" height="' + H + '" fill="' + bg + '"/>');
    if (c.ok && c.pm) {
      var g = c.g, th = g.thM, thd = th / DEG, be = g.beta / DEG, pm = c.pm, y0 = p.y0;
      // geometry for one wavelength: hit point P on the mirror, foot point F, where the ray meets the grating (S)
      function geo(gg) {
        var t2 = gg.thM, n2 = [-Math.sin(t2), Math.cos(t2)], u2 = [Math.cos(t2), Math.sin(t2)];
        var F2 = [C[0] - pm.R * n2[0], C[1] - pm.R * n2[1]], P2 = [F2[0] - F2[1] / u2[1] * u2[0], 0];
        var d2 = [Math.cos(2 * t2), Math.sin(2 * t2)], ga = (90 + gg.beta / DEG) * DEG, gu2 = [Math.cos(ga), Math.sin(ga)];
        var k2 = ((G[0] - P2[0]) * gu2[1] - (G[1] - P2[1]) * gu2[0]) / (d2[0] * gu2[1] - d2[1] * gu2[0]);
        return { F: F2, P: P2, S: [P2[0] + k2 * d2[0], P2[1] + k2 * d2[1]] };
      }
      var C = [-pm.X0mL, pm.H], G = [0, y0];
      var gm = geo(g), F = gm.F, P = gm.P, S = gm.S;
      var gAng = 90 + be;                         // grating surface (facing down) at lab angle 90° + β from +z
      // scale and origin from the whole visible scan, so that the grating pivot G and the axis C stay put
      var xs = [C[0], G[0]], ys = [C[1], G[1], 0];
      var ss = [], fts = [], hz = [];             // hit positions along the mirror surface, from the foot point F
      for (var wv = 380; wv <= 720; wv += 5) {
        var gv = sxAngles(frameOf(p), wv); if (!gv) continue;
        var q = geo(gv); xs.push(q.P[0], q.F[0]); ys.push(q.F[1]);
        ss.push((q.P[0] - q.F[0]) * Math.cos(gv.thM) + (q.P[1] - q.F[1]) * Math.sin(gv.thM)); fts.push([q.F, gv.thM]); hz.push([wv, ss[ss.length - 1]]);
      }
      // a long premirror (2.5·Y0, at least the hit zone): fixed to the arm, with the zone where 380–720 nm
      // land near its downstream end (the grating leaves no room there), so the beam does not hit the middle; in the visible the hit point
      // moves only ~1 mm, at grazing angles (X-ray widgets) much more
      var hmin = Math.min.apply(null, ss), hmax = Math.max.apply(null, ss), hc = (hmin + hmax) / 2, Lm = Math.max(2.5 * y0, (hmax - hmin) * 1.3);
      var ms1 = hc - 0.8 * Lm, ms2 = hc + 0.2 * Lm;
      // the mirror ends at every angle of the scan belong in the picture too
      (function () {
        fts.forEach(function (f) { [ms1, ms2].forEach(function (sv) { xs.push(f[0][0] + Math.cos(f[1]) * sv); ys.push(f[0][1] + Math.sin(f[1]) * sv); }); });
      })();
      var xmin = Math.min.apply(null, xs), xmax = Math.max.apply(null, xs), ymin = Math.min.apply(null, ys), ymax = Math.max.apply(null, ys);
      // The whole mount scales with b (R, H and X0 − L are proportional to it, the angles are not
      // affected). Fitting the picture would hide that, so the drawing grows with Y0 up to
      // Y0 = 15 mm and is only then shrunk to fit; the scale bar shows the change.
      var fit = Math.min(420 / Math.max(1e-9, xmax - xmin), 300 / Math.max(1e-9, ymax - ymin));
      sc = fit * Math.min(1, y0 / 15);
      ox0 = 400 - (xmin + xmax) / 2 * sc;
      oy0 = 70 + 300 / 2 + (ymax + ymin) / 2 * sc;
      var Pp = Q(P[0], P[1]), Gp = Q(G[0], G[1]), Sp = Q(S[0], S[1]), Cp = Q(C[0], C[1]), Fp = Q(F[0], F[1]);
      // fan of other wavelengths from the grating (mirror image of the face-up case)
      var sa = Math.sin(g.alpha);
      var nx0 = out.length;
      otherOrders(p).forEach(function (o) {
        var m2 = o.m2, ends = [];
        out.push('<g opacity="' + NEXT_OPACITY + '">');
        for (var w2 = o.lo; w2 <= o.hi; w2 += wlStep(o)) {
          var t2 = m2 * p.N * 1e-6 * w2 - sa; if (Math.abs(t2) > 1) continue;
          var a2 = -(Math.asin(t2) / DEG - be);
          Lp(Sp, [Sp[0] + 195 * Math.cos(a2 * DEG), Sp[1] - 195 * Math.sin(a2 * DEG)], 'stroke="' + nextColor(w2) + '" stroke-width="3"');
          ends.push([w2, a2]);
        }
        out.push("</g>");
        ends.forEach(function (e, i) { if (i === 0 || i === ends.length - 1) Lp(Sp, [Sp[0] + 195 * Math.cos(e[1] * DEG), Sp[1] - 195 * Math.sin(e[1] * DEG)], 'stroke="white" stroke-width="1.2" stroke-dasharray="6,5" stroke-opacity="0.8"'); });
        [ends[0], ends[ends.length - 1]].forEach(function (e, i) {
          if (!e || (i === 1 && ends.length === 1)) return;
          txtP(Sp[0] + 205 * Math.cos(e[1] * DEG), Sp[1] - 205 * Math.sin(e[1] * DEG), e[0] + " nm (m = " + m2 + ")", { color: nextColor(e[0]), base: "middle", rot: -e[1], size: 11, opacity: 0.7 });
        });
      });
      var nxSeg = out.splice(nx0);
      for (var w = 380; w <= 720 && !g.zero; w += 1) {
        var sb = p.m * p.N * 1e-6 * w - sa; if (Math.abs(sb) > 1) continue;
        var a = -(Math.asin(sb) / DEG - be); Lp(Sp, [Sp[0] + 210 * Math.cos(a * DEG), Sp[1] - 210 * Math.sin(a * DEG)], 'stroke="' + wl2rgb(w) + '" stroke-width="3" stroke-opacity="0.55"');
      }
      out.push.apply(out, nxSeg);   // next order on top, so the overlap shows through
      if (!g.zero) [400, 500, 600, 700].forEach(function (w) {
        var sb = p.m * p.N * 1e-6 * w - sa; if (Math.abs(sb) > 1) return;
        var a = -(Math.asin(sb) / DEG - be);
        txtP(Sp[0] + 222 * Math.cos(a * DEG), Sp[1] - 222 * Math.sin(a * DEG), w + " nm", { color: wl2rgb(w), base: "middle", rot: -a, size: 12 });
      });
      // fixed lines: incoming at y = 0, exit at y = Y0
      Lp([0, Pp[1]], [W, Pp[1]], 'stroke="' + fg + '" stroke-dasharray="1,4"');
      Lp([0, Gp[1]], [W, Gp[1]], 'stroke="' + fg + '" stroke-dasharray="1,4"');
      // mount: axis C, perpendicular R to the foot point F, the mirror surface line from F to P
      var ARM1 = 0;
      out.push('<circle cx="' + fmt(Cp[0], 1) + '" cy="' + fmt(Cp[1], 1) + '" r="5" fill="none" stroke="#e0b050" stroke-width="2"/>');
      txtP(Cp[0] + 9, Cp[1] - 8, "C", { color: "#e0b050", size: 15 });
      // optics
      // premirror fixed to a rigid arm: from the axis C perpendicular to the surface plane (length R,
      // to the foot point F), right-angled bend behind the mirror, then along the surface to the
      // mirror body. The whole piece turns about C; the hit point P wanders over the mirror surface.
      // (In the real mount the arm lies beside the beam plane.)
      var uM = [Math.cos(th), Math.sin(th)], nM = [-Math.sin(th), Math.cos(th)], thkL = 30 / sc;
      var s1 = ms1, s2 = ms2;
      // the body is offset perpendicular to the surface in the picture (not in the lab), so that the
      // mirror stays a rectangular block also when the heights are stretched
      var A0 = Q(F[0] + uM[0] * s1, F[1] + uM[1] * s1), B0 = Q(F[0] + uM[0] * s2, F[1] + uM[1] * s2);
      var uL = Math.hypot(B0[0] - A0[0], B0[1] - A0[1]) || 1, uS = [(B0[0] - A0[0]) / uL, (B0[1] - A0[1]) / uL], nS = [-uS[1], uS[0]];
      var bodyRef = Q(F[0] - nM[0], F[1] - nM[1]), Fq = Q(F[0], F[1]);
      if ((bodyRef[0] - Fq[0]) * nS[0] + (bodyRef[1] - Fq[1]) * nS[1] < 0) nS = [-nS[0], -nS[1]];
      var thkPx = thkL * sc;
      function on(sv, dn) { var q = Q(F[0] + uM[0] * sv, F[1] + uM[1] * sv), d = dn * sc; return [q[0] + nS[0] * d, q[1] + nS[1] * d]; }
      var sNear = Math.abs(s1) < Math.abs(s2) ? s1 : s2, Kp = on(0, thkL * 1.6), Jp = on(sNear, thkL * 1.6);
      out.push('<polyline points="' + [Cp, Kp, Jp, on(sNear, thkL)].map(function (q) { return fmt(q[0], 1) + "," + fmt(q[1], 1); }).join(" ") +
        '" fill="none" stroke="#e0b050" stroke-width="3" stroke-linejoin="miter" stroke-opacity="0.85"/>');
      out.push('<polygon points="' + [on(s1, 0), on(s2, 0), on(s2, thkL), on(s1, thkL)].map(function (q) { return fmt(q[0], 1) + "," + fmt(q[1], 1); }).join(" ") + '" fill="#8a8f99"/>');
      Lp(on(0, 0), on(sNear, 0), 'stroke="#8a8f99" stroke-width="1" stroke-dasharray="3,3"');
      // where 380–720 nm hit the mirror (in the visible only about a millimetre)
      for (var ih = 1; ih < hz.length; ih++) Lp(on(hz[ih - 1][1], -0.6 / sc), on(hz[ih][1], -0.6 / sc), 'stroke="' + wl2rgb(hz[ih][0]) + '" stroke-width="3"');
      txtP((Cp[0] + Kp[0]) / 2 + 7, (Cp[1] + Kp[1]) / 2, "R", { color: "#e0b050", size: 13 });
      out.push('<circle cx="' + fmt(Pp[0], 1) + '" cy="' + fmt(Pp[1], 1) + '" r="3.5" fill="white"/>');
      plateP(Gp, gAng, 120, 30, 1);               // grating, body above its surface
      out.push('<circle cx="' + fmt(Gp[0], 1) + '" cy="' + fmt(Gp[1], 1) + '" r="5" fill="' + bg + '" stroke="#e0b050" stroke-width="2"/>');
      // grating normal (pointing down into the beam side) and angles, measured from the ray to the normal
      var nA = gAng - 90;
      Lp(Gp, [Gp[0] + 130 * Math.cos(nA * DEG), Gp[1] - 130 * Math.sin(nA * DEG)], 'stroke="' + fg + '" stroke-dasharray="2,3"');
      txtP(Gp[0] + 145 * Math.cos(nA * DEG), Gp[1] - 145 * Math.sin(nA * DEG), de ? "Normale" : "normal", { size: 12, anchor: "middle", base: "middle" });
      var mA = shortArc(Gp, 180 + 2 * thd, nA, 62);
      txtP(Gp[0] + 80 * Math.cos(mA * DEG), Gp[1] - 80 * Math.sin(mA * DEG), "α", { color: "white", size: 17, anchor: "middle", base: "middle" });
      if (Math.abs(be) > 1.5) {
        var mB = shortArc(Gp, 0, nA, 100);
        txtP(Gp[0] + 118 * Math.cos(mB * DEG), Gp[1] - 118 * Math.sin(mB * DEG), "β", { color: "white", size: 17, anchor: "middle", base: "middle" });
      }
      arcP(Pp, 180, 180 + thd, 48, false);
      txtP(Pp[0] - 64 * Math.cos(thd / 2 * DEG), Pp[1] + 64 * Math.sin(thd / 2 * DEG), "θ<tspan font-size=\"11\" dy=\"4\">M</tspan>", { color: "white", size: 16, anchor: "middle", base: "middle" });
      // rays
      Lp([16, Pp[1]], Pp, 'stroke="white" stroke-width="3" marker-end="url(#gs-ray)"');
      Lp(Pp, Sp, 'stroke="white" stroke-width="3" marker-end="url(#gs-ray)"');
      Lp(Sp, [Sp[0] + 280, Sp[1]], 'stroke="white" stroke-width="3" marker-end="url(#gs-ray)"');
      txtP(20, Pp[1] - 12, t.white, { color: "white", size: 15 });
      txtP(Math.min(Sp[0] + 290, W - 12), Sp[1] - 14, (de ? "Austritt (fest): " : "exit (fixed): ") + (g.zero ? (de ? "weiß, m = 0" : "white, m = 0") : fmtLoc(p.lambda, 0, lang) + " nm"), { color: "white", anchor: Sp[0] + 290 + 170 > W ? "end" : "start" });
      // offset Y0
      var hx = Math.min(Pp[0], Cp[0]) - 50;
      Lp([hx, Pp[1]], [hx, Gp[1]], 'stroke="' + fg + '" marker-start="url(#gs-arr)" marker-end="url(#gs-arr)"');
      txtP(hx - 6, (Pp[1] + Gp[1]) / 2, "Y0 = 2b = " + fmtLoc(y0, 1, lang) + " mm", { anchor: "end", base: "middle", size: 12 });
      txtP(Pp[0], Pp[1] + 34, de ? "Vorspiegel" : "premirror", { anchor: "middle", size: 12 });
      txtP(Gp[0] - 50, Gp[1] - 40, de ? "Gitter (um 180° gedreht)" : "grating (turned by 180°)", { anchor: "end", size: 12 });
      // scale bar: a round length close to 100 px
      var mm = 100 / sc, e10 = Math.pow(10, Math.floor(Math.log10(mm))), bar = [1, 2, 5, 10].map(function (k) { return k * e10; }).filter(function (v) { return v * sc <= 140; }).pop() || e10;
      var sbx = 30, sby = H - 128;                    // bottom left, above the lab frame
      Lp([sbx, sby], [sbx + bar * sc, sby], 'stroke="' + fg + '" stroke-width="2"');
      Lp([sbx, sby - 5], [sbx, sby + 5], 'stroke="' + fg + '" stroke-width="2"');
      Lp([sbx + bar * sc, sby - 5], [sbx + bar * sc, sby + 5], 'stroke="' + fg + '" stroke-width="2"');
      txtP(sbx + bar * sc / 2, sby - 9, fmtLoc(bar, bar < 1 ? 2 : 0, lang) + " mm", { anchor: "middle", size: 12 });
    } else {
      txtP(W - 16, 26, de ? "Keine Lösung für diese Werte." : "No solution for these values.", { anchor: "end", color: "#e8a0a0" });
    }
    // axes glyph and footer
    var ox = 70, oy = H - 40;
    out.push('<line x1="' + ox + '" y1="' + oy + '" x2="' + (ox + 45) + '" y2="' + oy + '" stroke="' + fg + '" marker-end="url(#gs-arr)"/>');
    out.push('<line x1="' + ox + '" y1="' + oy + '" x2="' + ox + '" y2="' + (oy - 45) + '" stroke="' + fg + '" marker-end="url(#gs-arr)"/>');
    out.push('<circle cx="' + ox + '" cy="' + oy + '" r="7" fill="none" stroke="' + fg + '"/><path d="M' + (ox - 5) + "," + (oy - 5) + " L" + (ox + 5) + "," + (oy + 5) + " M" + (ox - 5) + "," + (oy + 5) + " L" + (ox + 5) + "," + (oy - 5) + '" stroke="' + fg + '"/>');
    function T2(x, y, s, o) { o = o || {}; out.push('<text x="' + x + '" y="' + y + '" fill="' + fg + '" font-size="' + (o.size || 13) + '" text-anchor="' + (o.anchor || "start") + '" paint-order="stroke" stroke="' + bg + '" stroke-width="4">' + s + "</text>"); }
    T2(ox + 52, oy + 5, "z", { size: 14 }); T2(ox - 14, oy + 5, "x", { size: 14, anchor: "end" }); T2(ox, oy - 52, de ? "Laborsystem" : "lab frame", { size: 14, anchor: "middle" });
    out.push("</svg>");
    return out.join("");
  }

  function resultsSX(p, lang) {
    var c = computeSX(p), L = function (v, d) { return fmtLoc(v, d, lang); }, de = lang === "de";
    if (!c.ok) return "<p>" + (de ? "Keine Lösung: Für diese Werte gibt es kein α, β mit cos β = cff · cos α (cff > 1 verlangt m > 0, cff < 1 verlangt m < 0), oder der Vorspiegel müsste über 90° streifend stehen." : "No solution: no α, β with cos β = cff · cos α for these values (cff > 1 needs m > 0, cff < 1 needs m < 0), or the premirror would exceed 90° grazing.") + "</p>";
    var g = c.g, rows = [];
    if (c.zero) return resultsZero(p, c, L, de);
    rows.push([de ? "Einstellung" : "setting", "N = " + p.N + (de ? " Linien/mm" : " lines/mm") + ", m = " + p.m + ", cff = cos β / cos α = " + L(p.cff, 3) + " " + (p.thRange ? (de ? "(aus α, β)" : "(from α, β)") : (de ? "(fest)" : "(fixed)"))]);
    rows.push([de ? "Vorspiegel-Aufhängung" : "premirror mount", (de ? "Pimpale et al. (1991), Achse C, Kalibrierwinkel θM = " : "Pimpale et al. (1991), axis C, calibration angles θM = ") + [p.a1, p.a2, p.a3].map(function (v) { return L(v, 2); }).join(", ") + "°"]);
    rows.push([de ? "Gitterlage" : "grating orientation", de ? "um 180° gedreht (Vorspiegel strahlt nach oben), lokale x-Achse zeigt aus dem Bild" : "turned by 180° (premirror reflects upwards), local x axis points out of the image"]);
    if (p.xray) rows.push([de ? "Winkel im Bild" : "angles in the picture", de ? "wahre Werte; bei Überhöhung erscheinen sie im Bild größer" : "true values; with the vertical stretch they look larger"]);
    rows.push(["E (" + p.lambda + " nm)", L(c.E, 4) + " eV"]);
    rows.push(["α", L(g.alpha / DEG, 3) + "°  (grazingAlpha = " + L(90 - g.alpha / DEG, 3) + "°)"]);
    rows.push(["β", L(g.beta / DEG, 3) + "°  (grazingBeta = " + L(90 + g.beta / DEG, 3) + "°)"]);
    rows.push([de ? "Ablenkung am Gitter 2θ = α − β" : "deviation at the grating 2θ = α − β", L((g.alpha - g.beta) / DEG, 3) + "°"]);
    rows.push([de ? "Vorspiegel θM = 90° − (α − β)/2 (streifend)" : "premirror θM = 90° − (α − β)/2 (grazing)", L(g.thM / DEG, 3) + "°"]);
    if (c.pm) {
      rows.push([de ? "Aufhängung (Pimpale): R, H, X0 − L" : "mount (Pimpale): R, H, X0 − L", L(c.pm.R, 4) + " mm, " + L(c.pm.H, 4) + " mm, " + L(c.pm.X0mL, 4) + " mm"]);
      rows.push([de ? "Treffpunkt auf dem Spiegel (premirrorHitOffsetZ)" : "hit point on the mirror (premirrorHitOffsetZ)", L(c.hit, 3) + " mm"]);
      rows.push([de ? "Abstand Spiegel–Gitter (RAY-UI)" : "mirror–grating distance (RAY-UI)", L(c.Lpg, 3) + " mm  (" + (de ? "ideal " : "ideal ") + L(c.Lideal, 3) + " mm)"]);
      rows.push([de ? "Abweichung vom Gitterpol entlang z" : "miss of the grating pole along z", L(c.miss * 1e3, 2) + " µm"]);
    } else {
      rows.push([de ? "Aufhängung (Pimpale)" : "mount (Pimpale)", de ? "nicht bestimmbar: die drei Kalibrierwinkel müssen verschieden sein" : "undefined: the three calibration angles must differ"]);
    }
    rows.push(["dλ/dβ", L(c.dldb * 1e-3, 4) + " nm/mrad"]);
    rows.push(["dE/dβ", p.xray ? L(c.dEdb * 1e-3, 3) + " eV/mrad" : L(c.dEdb, 3) + " meV/mrad"]);
    rows.push(["Δβ = " + (de ? "Breite/Abstand (fiktiver Spalt)" : "width/distance (fictitious slit)"), p.xray ? L(c.dbeta * 1e6, 2) + " µrad" : L(c.dbeta * 1e3, 3) + " mrad"]);
    rows.push(["Δλ / ΔE", L(c.dl, p.xray ? 5 : 3) + " nm / " + L(c.dE * 1e3, 2) + " meV"]);
    rows.push(["λ/Δλ = E/ΔE", L(c.R, 0)]);
    if (c.range && !p.xray) rows.push([de ? "erreichbarer Bereich bei diesem cff und m" : "reachable range at this cff and m", (c.range[0] <= 1 ? "λ ≤ " + c.range[1] : c.range[0] + "–" + c.range[1]) + " nm"]);
    var orw = orderRows(p, c, L, de);
    if (orw.length) rows.push.apply(rows, orw);
    else {
      var ov = [];
      [p.m - 1, p.m + 1, p.m + 2].sort(function (a, b) { return Math.abs(a) - Math.abs(b); }).forEach(function (mm) {
        if (mm === 0 || mm === p.m || Math.sign(mm) !== Math.sign(p.m)) return;
        var lo = p.lambda * p.m / mm; ov.push(L(lo, 1) + " nm = " + L(HC / lo, 3) + " eV (m = " + mm + ")");
      });
      if (ov.length) rows.push([de ? "ebenfalls im Austritt, andere Ordnung" : "also at the exit, other order", ov.join(", ")]);
    }
    rows.push.apply(rows, sameLambdaRows(p, L, de, "sx"));
    return "<table><tbody>" + rows.map(function (x) { return "<tr><td>" + x[0] + "</td><td>" + x[1] + "</td></tr>"; }).join("") + "</tbody></table>" +
      '<p class="gd-note">' + (de ? "Aufhängung wie RAY-UI (MonochromatorPremirror, Pimpale et al., Appl. Opt. 30, 1591 (1991)), mit premirrorShiftZ = 0 und ψ0 = 0. Bei den drei Kalibrierwinkeln trifft der Strahl den Gitterpol exakt, dazwischen weicht er um die angegebene Strecke ab. Spalt fiktiv, senkrecht zum Austrittsstrahl." :
        "Mount as in RAY-UI (MonochromatorPremirror, Pimpale et al., Appl. Opt. 30, 1591 (1991)), with premirrorShiftZ = 0 and ψ0 = 0. At the three calibration angles the ray hits the grating pole exactly, in between it misses by the distance given. Slit fictitious, normal to the exit ray.") + "</p>";
  }

  // zero order m = 0, cff = 1: β = −α, the grating acts as a mirror; all wavelengths leave along the exit
  function resultsZero(p, c, L, de) {
    var g = c.g, rows = [];
    rows.push([de ? "Einstellung" : "setting", "N = " + p.N + (de ? " Linien/mm" : " lines/mm") + ", m = 0, cff = 1 " +
      (de ? "(nullte Ordnung, wie RAY-UI: α bleibt, β = −α)" : "(zero order, as RAY-UI: α kept, β = −α)")]);
    rows.push([de ? "Nullte Ordnung" : "zero order", de ? "Spiegelreflexion am Gitter, keine Dispersion: alle " + (p.xray ? "Energien" : "Wellenlängen") + " verlassen das Gitter im Austritt" :
      "mirror reflection at the grating, no dispersion: all " + (p.xray ? "energies" : "wavelengths") + " leave along the exit"]);
    rows.push([de ? "Vorspiegel-Aufhängung" : "premirror mount", (de ? "Pimpale et al. (1991), Achse C, Kalibrierwinkel θM = " : "Pimpale et al. (1991), axis C, calibration angles θM = ") + [p.a1, p.a2, p.a3].map(function (v) { return L(v, 2); }).join(", ") + "°"]);
    rows.push(["α", L(g.alpha / DEG, 3) + "°  (grazingAlpha = " + L(90 - g.alpha / DEG, 3) + "°)"]);
    rows.push(["β = −α", L(g.beta / DEG, 3) + "°  (grazingBeta = " + L(90 + g.beta / DEG, 3) + "°)"]);
    rows.push([de ? "Ablenkung am Gitter 2θ = 2α" : "deviation at the grating 2θ = 2α", L((g.alpha - g.beta) / DEG, 3) + "°"]);
    rows.push([de ? "Vorspiegel θM = 90° − α = α_g" : "premirror θM = 90° − α = α_g", L(g.thM / DEG, 3) + "°"]);
    if (c.pm) {
      rows.push([de ? "Aufhängung (Pimpale): R, H, X0 − L" : "mount (Pimpale): R, H, X0 − L", L(c.pm.R, 4) + " mm, " + L(c.pm.H, 4) + " mm, " + L(c.pm.X0mL, 4) + " mm"]);
      rows.push([de ? "Abweichung vom Gitterpol entlang z" : "miss of the grating pole along z", L(c.miss * 1e3, 2) + " µm"]);
    }
    if ((p.orders || []).length) rows.push([de ? "andere Ordnungen" : "other orders", de ? "bei diesem α als transparente Fächer: m > 0 auf der einen, m < 0 auf der anderen Seite der nullten Ordnung" :
      "at this α as transparent fans: m > 0 on one side of the zero order, m < 0 on the other"]);
    return "<table><tbody>" + rows.map(function (x) { return "<tr><td>" + x[0] + "</td><td>" + x[1] + "</td></tr>"; }).join("") + "</tbody></table>";
  }

  // ---- SX700 in the soft X-ray range ---------------------------------------------------
  // Same mount and formulas as buildSX, but the energy E (eV) is the input and the fan covers
  // 50–700 eV. False colours: log E is mapped onto the visible scale, low energy red, high
  // energy violet (as long and short wavelengths in the visible). Energies outside 50–700 eV
  // (other orders) are drawn lavender above and rose below, like UV and IR in the other widgets.
  // The angles are only a few degrees, so the picture is stretched vertically by a factor V;
  // directions are drawn as they appear in the stretched picture, the numbers are the true ones.
  var XE0 = 50, XE1 = 700;
  function xcol(E) {
    if (E > XE1 * 1.0001) return "#b4a8f0";
    if (E < XE0 * 0.9999) return "#e8a0a0";
    var s = Math.log(E / XE0) / Math.log(XE1 / XE0);
    return wl2rgb(700 - s * 300);
  }
  function buildSXX(p, lang) {
    var t = T[lang] || T.de, de = lang === "de", c = computeSX(p);
    var W = 900, H = 450, bg = "#14161c", fg = "#c8ccd4", out = [];
    var sc = 1, V = 1, ox0 = 0, oy0 = 0;
    function Q(x, y) { return [ox0 + x * sc, oy0 - y * sc * V]; }
    function S(a) { return Math.atan2(V * Math.sin(a * DEG), Math.cos(a * DEG)) / DEG; }   // lab angle -> screen angle (deg, ccw)
    function Lp(A, B, attr) { out.push('<line x1="' + fmt(A[0], 1) + '" y1="' + fmt(A[1], 1) + '" x2="' + fmt(B[0], 1) + '" y2="' + fmt(B[1], 1) + '" ' + attr + "/>"); }
    function Rp(o, aScr, r) { return [o[0] + r * Math.cos(aScr * DEG), o[1] - r * Math.sin(aScr * DEG)]; }
    function txtP(x, y, s, o) {
      o = o || {};
      out.push('<text x="' + fmt(x, 1) + '" y="' + fmt(y, 1) + '" fill="' + (o.color || fg) + '"' + (o.opacity ? ' fill-opacity="' + o.opacity + '"' : "") + ' font-size="' + (o.size || 14) +
        '" text-anchor="' + (o.anchor || "start") + '" dominant-baseline="' + (o.base || "alphabetic") + '"' +
        (o.rot !== undefined ? ' transform="rotate(' + fmt(o.rot, 2) + ' ' + fmt(x, 1) + ' ' + fmt(y, 1) + ')"' : "") +
        ' paint-order="stroke" stroke="' + bg + '" stroke-width="4" stroke-linejoin="round">' + s + "</text>");
    }
    function arcP(o, a1, a2, r) {
      var pts = [];
      for (var i = 0; i <= 40; i++) { var a = (a1 + (a2 - a1) * i / 40) * DEG; pts.push(fmt(o[0] + r * Math.cos(a), 1) + "," + fmt(o[1] - r * Math.sin(a), 1)); }
      out.push('<polyline points="' + pts.join(" ") + '" fill="none" stroke="white" stroke-width="1.5"/>');
    }
    function plateP(o, ang, len, thick, bodySide) {
      var u = [Math.cos(ang * DEG), -Math.sin(ang * DEG)], n = [u[1] * bodySide, -u[0] * bodySide];
      var p1 = [o[0] - u[0] * len / 2, o[1] - u[1] * len / 2], p2 = [o[0] + u[0] * len / 2, o[1] + u[1] * len / 2];
      var pts = [p1, p2, [p2[0] + n[0] * thick, p2[1] + n[1] * thick], [p1[0] + n[0] * thick, p1[1] + n[1] * thick]];
      out.push('<polygon points="' + pts.map(function (q) { return fmt(q[0], 1) + "," + fmt(q[1], 1); }).join(" ") + '" fill="#8a8f99"/>');
    }
    var E = HC / p.lambda;
    out.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + " " + H + '" font-family="system-ui, -apple-system, Segoe UI, sans-serif" role="img">');
    out.push('<defs><marker id="gx-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="white"/></marker>' +
      '<marker id="gx-ray" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="white"/></marker>' +
      '<linearGradient id="gx-bar" x1="0" x2="1" y1="0" y2="0">' + [0, 0.25, 0.5, 0.75, 1].map(function (s) { return '<stop offset="' + s + '" stop-color="' + wl2rgb(700 - s * 300) + '"/>'; }).join("") + "</linearGradient></defs>");
    out.push('<rect width="' + W + '" height="' + H + '" fill="' + bg + '"/>');
    if (c.ok && c.pm) {
      var g = c.g, th = g.thM, thd = th / DEG, be = g.beta / DEG, pm = c.pm, y0 = p.y0;
      var C = [-pm.X0mL, pm.H], G = [0, y0];
      function geo(gg) {
        var t2 = gg.thM, n2 = [-Math.sin(t2), Math.cos(t2)], u2 = [Math.cos(t2), Math.sin(t2)];
        var F2 = [C[0] - pm.R * n2[0], C[1] - pm.R * n2[1]], P2 = [F2[0] - F2[1] / u2[1] * u2[0], 0];
        var d2 = [Math.cos(2 * t2), Math.sin(2 * t2)], ga = (90 + gg.beta / DEG) * DEG, gu2 = [Math.cos(ga), Math.sin(ga)];
        var k2 = ((G[0] - P2[0]) * gu2[1] - (G[1] - P2[1]) * gu2[0]) / (d2[0] * gu2[1] - d2[1] * gu2[0]);
        return { F: F2, P: P2, S: [P2[0] + k2 * d2[0], P2[1] + k2 * d2[1]] };
      }
      var gm = geo(g), F = gm.F, P = gm.P, Sx = gm.S;
      // horizontal scale from the whole 50–700 eV scan, vertical stretch V so that the height fills the frame
      var xs = [C[0], G[0]], ys = [C[1], G[1], 0];
      var ss = [], fts = [];                      // hit positions along the mirror surface, from the foot point F
      // frame and mirror length: from the 50–700 eV scan at this cff, or, with free α and β, from a
      // fixed premirror range θM = 1.5–10°, so that the scale does not change while α or β move
      var scan = [];
      if (p.thRange) for (var tq = p.thRange[0]; tq <= p.thRange[1] + 1e-9; tq += 0.1) scan.push({ thM: tq * DEG, beta: g.beta });
      else for (var ev = XE0; ev <= XE1 * 1.0001; ev *= 1.05) { var gq = sxAngles(frameOf(p), HC / ev); if (gq) scan.push(gq); }
      for (var iq = 0; iq < scan.length; iq++) {
        var gv = scan[iq];
        var q = geo(gv); xs.push(q.P[0], q.F[0]); ys.push(q.F[1]);
        ss.push((q.P[0] - q.F[0]) * Math.cos(gv.thM) + (q.P[1] - q.F[1]) * Math.sin(gv.thM)); fts.push([q.F, gv.thM]);
      }
      // the mirror ends at every angle of the scan belong in the picture too
      (function () {
        var a1 = Math.min.apply(null, ss), a2 = Math.max.apply(null, ss), am = (a1 + a2) / 2, hf = (a2 - a1) / 2 * 1.15;
        fts.forEach(function (f) { [am - hf, am + hf].forEach(function (sv) { xs.push(f[0][0] + Math.cos(f[1]) * sv); ys.push(f[0][1] + Math.sin(f[1]) * sv); }); });
      })();
      var xmin = Math.min.apply(null, xs), xmax = Math.max.apply(null, xs), ymin = Math.min.apply(null, ys), ymax = Math.max.apply(null, ys);
      sc = 340 / Math.max(1e-9, xmax - xmin);
      V = Math.max(1, Math.min(50, 240 / Math.max(1e-9, (ymax - ymin) * sc)));
      V = p.trueScale ? 1 : (V > 2 ? Math.floor(V) : V);
      ox0 = 180 - xmin * sc;
      oy0 = 95 + 280 / 2 + (ymax + ymin) / 2 * sc * V;
      var Pp = Q(P[0], P[1]), Gp = Q(G[0], G[1]), Sp = Q(Sx[0], Sx[1]), Cp = Q(C[0], C[1]), Fp = Q(F[0], F[1]), gS0 = S(90 + be);
      var sa = Math.sin(g.alpha), FAN = 200;
      function dirOf(mm, ee) { var sb = mm * p.N * 1e-6 * (HC / ee) - sa; if (Math.abs(sb) > 1) return null; return S(-(Math.asin(sb) / DEG - be)); }
      // order sides (RAY-UI): the zero order beta = -alpha (specular) separates the inside orders m > 0
      // (cff > 1, farther from the surface) from the outside orders m < 0 (cff < 1, between zero order and surface)
      var z0 = dirOf(0, 100), inPos = p.m > 0, RW = FAN + 30, amin = z0, am = Math.abs(p.m) || 1;
      for (var eq = XE0; eq <= XE1 * 1.0001; eq *= 1.02) { var aq = dirOf(am, eq); if (aq !== null && aq > -89) amin = Math.min(amin, aq); }
      amin = Math.max(-85, amin - 3);
      function wedge(a1, a2, col, op) {
        var pts = [Sp];
        for (var i = 0; i <= 30; i++) pts.push(Rp(Sp, a1 + (a2 - a1) * i / 30, RW));
        out.push('<polygon points="' + pts.map(function (q) { return fmt(q[0], 1) + "," + fmt(q[1], 1); }).join(" ") + '" fill="' + col + '" fill-opacity="' + op + '"/>');
      }
      var COLP = "#4fb3ff", COLN = "#ffa040";
      var zr = g.zero;
      wedge(z0, gS0, COLN, zr ? 0.12 : inPos ? 0.07 : 0.2);
      wedge(amin, z0, COLP, zr ? 0.12 : inPos ? 0.2 : 0.07);
      var qz = Rp(Sp, z0, FAN + 75);
      if (!g.zero) Lp(Sp, qz, 'stroke="white" stroke-width="1.5" stroke-dasharray="2,4"');
      if (!g.zero) txtP(qz[0] + 4, qz[1], "m = 0", { color: "white", size: 12, base: "middle", rot: -z0 });
      // side labels outside the wedges: m < 0 next to the grating surface, m > 0 at the far edge of the inside fan
      var qN = Rp(Sp, gS0 + 2, RW + 4), qP = Rp(Sp, amin, RW + 6);
      txtP(qN[0] + 2, qN[1] - 4, "m < 0", { color: COLN, size: 13, base: "auto", opacity: inPos ? 0.7 : 1 });
      txtP(qP[0] + 2, qP[1] + 4, "m > 0", { color: COLP, size: 13, base: "hanging", opacity: inPos ? 1 : 0.7 });
      [[COLP, de ? "m > 0: Innenordnungen, cff > 1" : "m > 0: inside orders, cff > 1", inPos],
       [COLN, de ? "m < 0: Außenordnungen, cff < 1" : "m < 0: outside orders, cff < 1", !inPos]].forEach(function (r, i) {
        out.push('<rect x="' + (W - 446) + '" y="' + (H - 52 + 18 * i) + '" width="10" height="10" fill="' + r[0] + '" fill-opacity="' + (r[2] ? 0.8 : 0.35) + '"/>');
        txtP(W - 430, H - 47 + 18 * i, r[1], { color: r[0], size: 11, base: "middle", opacity: r[2] ? 1 : 0.65 });
      });
      var cffNow = Math.cos(g.beta) / Math.cos(g.alpha);
      var COLZ = "#e8e8e8", bcol = zr ? COLZ : inPos ? COLP : COLN;
      var badge = zr ? (de ? "m = 0 · nullte Ordnung · cff = 1 (Spiegel)" : "m = 0 · zero order · cff = 1 (mirror)") : ((p.m > 0 ? "m = +" + p.m : "m = " + p.m) + (de ? (inPos ? " · Innenordnung · cff = " : " · Außenordnung · cff = ") : (inPos ? " · inside order · cff = " : " · outside order · cff = ")) +
        fmtLoc(cffNow, 3, lang) + (inPos ? " > 1" : " < 1"));
      out.push('<rect x="' + (W - 330) + '" y="14" width="316" height="28" rx="5" fill="' + bcol + '" fill-opacity="0.22" stroke="' + bcol + '"/>');
      txtP(W - 172, 29, badge, { color: bcol, size: 14, anchor: "middle", base: "middle" });
      // other orders: same sign as m, energies k/m times the fan, on top and transparent
      var nx0 = out.length;
      otherOrders(p).forEach(function (o) {
        var k = o.m2, f = p.m ? Math.abs(k / p.m) : 1, lo = Math.min(XE0, XE0 * f), hi = Math.max(XE1, XE1 * f), ends = [];
        out.push('<g opacity="' + NEXT_OPACITY + '">');
        for (var e2 = lo; e2 <= hi * 1.0001; e2 *= 1.004) {
          var a2 = dirOf(k, e2); if (a2 === null || a2 < -89 || a2 > 89) continue;
          Lp(Sp, Rp(Sp, a2, FAN - 15), 'stroke="' + xcol(e2) + '" stroke-width="3"');
          ends.push([e2, a2]);
        }
        out.push("</g>");
        [ends[0], ends[ends.length - 1]].forEach(function (e, i) {
          if (!e || (i === 1 && ends.length === 1)) return;
          Lp(Sp, Rp(Sp, e[1], FAN - 15), 'stroke="white" stroke-width="1.2" stroke-dasharray="6,5" stroke-opacity="0.8"');
          var q = Rp(Sp, e[1], FAN - 20);
          txtP(q[0], q[1], fmtLoc(e[0], 0, lang) + " eV (m = " + k + ")", { color: xcol(e[0]), base: "middle", anchor: "end", rot: -e[1], size: 11, opacity: 0.8 });
        });
      });
      var nxSeg = out.splice(nx0);
      for (var e1 = XE0; e1 <= XE1 * 1.0001 && !g.zero; e1 *= 1.004) {
        var a1 = dirOf(p.m, e1); if (a1 === null || a1 < -89 || a1 > 89) continue;
        Lp(Sp, Rp(Sp, a1, FAN), 'stroke="' + xcol(e1) + '" stroke-width="3" stroke-opacity="0.6"');
      }
      out.push.apply(out, nxSeg);
      if (!g.zero) [50, 100, 200, 400, 700].forEach(function (e) {
        var a = dirOf(p.m, e); if (a === null || a < -89 || a > 89) return;
        var q = Rp(Sp, a, FAN + 12);
        txtP(q[0], q[1], e + " eV", { color: xcol(e), base: "middle", rot: -a, size: 12 });
      });
      // fixed lines
      Lp([0, Pp[1]], [W, Pp[1]], 'stroke="' + fg + '" stroke-dasharray="1,4"');
      Lp([0, Gp[1]], [W, Gp[1]], 'stroke="' + fg + '" stroke-dasharray="1,4"');
      // mount
      var ARM2 = 0;
      out.push('<circle cx="' + fmt(Cp[0], 1) + '" cy="' + fmt(Cp[1], 1) + '" r="5" fill="none" stroke="#e0b050" stroke-width="2"/>');
      txtP(Cp[0] + 9, Cp[1] - 8, "C", { color: "#e0b050", size: 15 });
      // optics, drawn along their stretched directions
      var mS = S(thd), gS = S(90 + be) ;
      // premirror fixed to a rigid arm: from the axis C perpendicular to the surface plane (length R,
      // to the foot point F), right-angled bend behind the mirror, then along the surface to the
      // mirror body. The whole piece turns about C; the hit point P wanders over the mirror surface.
      // (In the real mount the arm lies beside the beam plane.)
      var uM = [Math.cos(th), Math.sin(th)], nM = [-Math.sin(th), Math.cos(th)], thkL = 27 / sc;
      var sNow = (P[0] - F[0]) * uM[0] + (P[1] - F[1]) * uM[1];
      ss.push(sNow);
      var s1 = Math.min.apply(null, ss), s2 = Math.max.apply(null, ss), sm = (s1 + s2) / 2;
      var half = Math.max((s2 - s1) / 2 * 1.15, 45 / sc);
      s1 = sm - half; s2 = sm + half;
      // the body is offset perpendicular to the surface in the picture (not in the lab), so that the
      // mirror stays a rectangular block also when the heights are stretched
      var A0 = Q(F[0] + uM[0] * s1, F[1] + uM[1] * s1), B0 = Q(F[0] + uM[0] * s2, F[1] + uM[1] * s2);
      var uL = Math.hypot(B0[0] - A0[0], B0[1] - A0[1]) || 1, uS = [(B0[0] - A0[0]) / uL, (B0[1] - A0[1]) / uL], nS = [-uS[1], uS[0]];
      var bodyRef = Q(F[0] - nM[0], F[1] - nM[1]), Fq = Q(F[0], F[1]);
      if ((bodyRef[0] - Fq[0]) * nS[0] + (bodyRef[1] - Fq[1]) * nS[1] < 0) nS = [-nS[0], -nS[1]];
      var thkPx = thkL * sc;
      function on(sv, dn) { var q = Q(F[0] + uM[0] * sv, F[1] + uM[1] * sv), d = dn * sc; return [q[0] + nS[0] * d, q[1] + nS[1] * d]; }
      var sNear = Math.abs(s1) < Math.abs(s2) ? s1 : s2, Kp = on(0, thkL * 1.6), Jp = on(sNear, thkL * 1.6);
      out.push('<polyline points="' + [Cp, Kp, Jp, on(sNear, thkL)].map(function (q) { return fmt(q[0], 1) + "," + fmt(q[1], 1); }).join(" ") +
        '" fill="none" stroke="#e0b050" stroke-width="3" stroke-linejoin="miter" stroke-opacity="0.85"/>');
      out.push('<polygon points="' + [on(s1, 0), on(s2, 0), on(s2, thkL), on(s1, thkL)].map(function (q) { return fmt(q[0], 1) + "," + fmt(q[1], 1); }).join(" ") + '" fill="#8a8f99"/>');
      Lp(on(0, 0), on(sNear, 0), 'stroke="#8a8f99" stroke-width="1" stroke-dasharray="3,3"');
      txtP((Cp[0] + Kp[0]) / 2 + 7, (Cp[1] + Kp[1]) / 2, "R", { color: "#e0b050", size: 13 });
      out.push('<circle cx="' + fmt(Pp[0], 1) + '" cy="' + fmt(Pp[1], 1) + '" r="3.5" fill="white"/>');
      plateP(Gp, gS, 110, 27, 1);
      out.push('<circle cx="' + fmt(Gp[0], 1) + '" cy="' + fmt(Gp[1], 1) + '" r="5" fill="' + bg + '" stroke="#e0b050" stroke-width="2"/>');
      // grazing angles (RAY-UI grazingAlpha = 90° − α, grazingBeta = 90° + β), true values in the labels
      var inS = S(2 * thd), ga = 90 - g.alpha / DEG, gb = 90 + be;
      // grazing α between the surface (upstream half, 180° + gS) and the reversed incoming ray (180° + inS)
      arcP(Gp, 180 + gS, 180 + inS, 70);
      var ma = Rp(Gp, 180 + (gS + inS) / 2, 80);
      txtP(ma[0] - 6, ma[1] + 6, p.grazing === false ? "α<tspan font-size=\"10\" dy=\"4\">n</tspan><tspan dy=\"-4\"> = " + fmtLoc(g.alpha / DEG, 3, lang) + "°</tspan>" : "α<tspan font-size=\"10\" dy=\"4\">g</tspan><tspan dy=\"-4\"> = " + fmtLoc(ga, 2, lang) + "°</tspan>", { color: "white", size: 13, anchor: "end", base: "hanging" });
      // grazing β between the exit ray (0°) and the surface (downstream half, gS)
      arcP(Gp, 0, gS, 110);
      var mb = Rp(Gp, gS / 2, 118);
      txtP(mb[0], mb[1] - 30, p.grazing === false ? "β<tspan font-size=\"10\" dy=\"4\">n</tspan><tspan dy=\"-4\"> = " + fmtLoc(be, 3, lang) + "°</tspan>" : "β<tspan font-size=\"10\" dy=\"4\">g</tspan><tspan dy=\"-4\"> = " + fmtLoc(gb, 2, lang) + "°</tspan>", { color: "white", size: 13, anchor: "start", base: "middle" });
      arcP(Pp, 180, 180 + mS, 48);
      txtP(Pp[0] - 56, Pp[1] + 18, "θ<tspan font-size=\"11\" dy=\"4\">M</tspan><tspan dy=\"-4\"> = " + fmtLoc(thd, 2, lang) + "°</tspan>", { color: "white", size: 14, anchor: "end", base: "middle" });
      // rays
      Lp([16, Pp[1]], Pp, 'stroke="white" stroke-width="3" marker-end="url(#gx-ray)"');
      Lp(Pp, Sp, 'stroke="white" stroke-width="3" marker-end="url(#gx-ray)"');
      Lp(Sp, [Sp[0] + FAN + 45, Sp[1]], 'stroke="white" stroke-width="3" marker-end="url(#gx-ray)"');
      txtP(20, Pp[1] - 12, de ? "Synchrotronstrahlung" : "synchrotron radiation", { color: "white", size: 15 });
      txtP(Sp[0] + FAN + 56, Sp[1] - 9, de ? "Austritt (fest)" : "exit (fixed)", { color: "white", size: 14, base: "middle" });
      if (g.zero) txtP(Sp[0] + FAN + 56, Sp[1] + 29, "m = 0", { color: "white", size: 14, base: "middle" });
 txtP(Sp[0] + FAN + 56, Sp[1] + 10, g.zero ? (de ? "alle Energien" : "all energies") : fmtLoc(E, 1, lang) + " eV", { color: "white", size: 14, base: "middle" });
      // offset Y0
      var hx = Math.max(110, Math.min(Pp[0], Cp[0]) - 40);
      Lp([hx, Pp[1]], [hx, Gp[1]], 'stroke="' + fg + '" marker-start="url(#gx-arr)" marker-end="url(#gx-arr)"');
      txtP(hx - 8, (Pp[1] + Gp[1]) / 2, "Y0 = " + fmtLoc(y0, 1, lang) + " mm", { anchor: "end", base: "middle", size: 12 });
      txtP(Pp[0], Pp[1] + 32, de ? "Vorspiegel" : "premirror", { anchor: "middle", size: 12 });
      txtP(Gp[0] - 20, Gp[1] - 78, de ? "Gitter (180° gedreht)" : "grating (turned by 180°)", { anchor: "middle", size: 12 });
      // stretch note right above the lab frame (bottom left); no separate scale bars
      txtP(20, H - 106, V === 1 ? (de ? "maßstabsgetreu" : "true scale") : (de ? "y " : "y ") + fmtLoc(V, 0, lang) + (de ? "-fach überhöht" : "× stretched"), { size: 13, color: "#e0b050" });
      // false-colour bar
      var bx = 150, by = H - 44, bw = 260;           // false-colour bar, bottom left next to the lab frame
      out.push('<rect x="' + bx + '" y="' + by + '" width="' + bw + '" height="10" fill="url(#gx-bar)"/>');
      [50, 100, 200, 400, 700].forEach(function (e) {
        var s = Math.log(e / XE0) / Math.log(XE1 / XE0), x = bx + s * bw;
        Lp([x, by + 10], [x, by + 14], 'stroke="' + fg + '"');
        txtP(x, by + 26, e + "", { anchor: "middle", size: 11 });
      });
      txtP(bx, by - 8, de ? "Fehlfarben: log E, 50–700 eV" : "false colours: log E, 50–700 eV", { size: 12 });
      txtP(bx + bw + 8, by + 26, "eV", { size: 11 });
    } else {
      txtP(W - 16, 26, de ? "Keine Lösung für diese Werte." : "No solution for these values.", { anchor: "end", color: "#e8a0a0" });
    }
    function T2(x, y, s, o) { o = o || {}; out.push('<text x="' + x + '" y="' + y + '" fill="' + fg + '" font-size="' + (o.size || 13) + '" text-anchor="' + (o.anchor || "start") + '" paint-order="stroke" stroke="' + bg + '" stroke-width="4">' + s + "</text>"); }
    // lab frame glyph (bottom left): z along the beam, y up, x into the image
    var lx = 45, ly = H - 20;
    out.push('<line x1="' + lx + '" y1="' + ly + '" x2="' + (lx + 45) + '" y2="' + ly + '" stroke="' + fg + '" marker-end="url(#gx-arr)"/>');
    out.push('<line x1="' + lx + '" y1="' + ly + '" x2="' + lx + '" y2="' + (ly - 45) + '" stroke="' + fg + '" marker-end="url(#gx-arr)"/>');
    out.push('<circle cx="' + lx + '" cy="' + ly + '" r="7" fill="none" stroke="' + fg + '"/><path d="M' + (lx - 5) + "," + (ly - 5) + " L" + (lx + 5) + "," + (ly + 5) + " M" + (lx - 5) + "," + (ly + 5) + " L" + (lx + 5) + "," + (ly - 5) + '" stroke="' + fg + '"/>');
    T2(lx + 52, ly + 5, "z", { size: 14 }); T2(lx - 14, ly + 5, "x", { size: 14, anchor: "end" }); T2(lx + 10, ly - 46, "y", { size: 14 });
    T2(20, ly - 64, de ? "Laborsystem" : "lab frame", { size: 13 });
    out.push("</svg>");
    return out.join("");
  }
  function resultsFree(p, lang) {
    var de = lang === "de";
    if (p.invalid) return "<p>" + (de ? "Keine Lösung: " : "No solution: ") + p.invalid + "</p>";
    if (p.zero) return resultsSXX(p, lang);
    var row = "<tr><td>" + (de ? "aus α, β: λ = (sin α + sin β)/(m N)" : "from α, β: λ = (sin α + sin β)/(m N)") + "</td><td>" + fmtLoc(p.lambda, 4, lang) + " nm = " + fmtLoc(HC / p.lambda, 2, lang) + " eV</td></tr>";
    return resultsSXX(p, lang).replace(/(<tbody><tr>.*?<\/tr>)/, "$1" + row);
  }
  function buildFree(p, lang) {
    if (p.invalid) return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 120"><rect width="900" height="120" fill="#14161c"/><text x="450" y="64" fill="#e8a0a0" font-size="15" text-anchor="middle" font-family="system-ui, sans-serif">' + p.invalid + "</text></svg>";
    return buildSXX(p, lang);
  }
  function resultsSXX(p, lang) {
    var E = HC / p.lambda;
    return resultsSX(p, lang).replace(/<tr><td>E \([^<]*\)<\/td><td>[^<]*<\/td><\/tr>/, "<tr><td>λ (" + fmtLoc(E, 1, lang) + " eV)</td><td>" + fmtLoc(p.lambda, 4, lang) + " nm</td></tr>");
  }


  var CSS = ".grating-dispersion-ui .gd-slider{width:100%;margin:.2em 0 .6em}.grating-dispersion-ui .gd-controls{display:flex;flex-wrap:wrap;gap:.6em 1.2em;margin:.5em 0}" +
    ".grating-dispersion-ui label{display:flex;flex-direction:column;font-size:.8em}.grating-dispersion-ui label.gd-check{flex-direction:row;align-items:center;gap:.3em;align-self:flex-end}.grating-dispersion-ui span.gd-check{display:flex;flex-direction:row;align-items:center;gap:.4em;align-self:flex-end;font-size:.8em}.grating-dispersion-ui span.gd-check label{flex-direction:row;align-items:center;font-size:1em}.grating-dispersion-ui .gd-slider-cap{font-size:.8em;margin-top:.2em}" +
    ".grating-dispersion-ui input[type=number]{width:7.5em;padding:.2em .3em;font:inherit}" +
    ".grating-dispersion-ui svg{width:100%;height:auto;display:block;border-radius:4px}" +
    ".grating-dispersion-ui table{font-size:.85em}.grating-dispersion-ui td{padding:.1em .8em .1em 0}" +
    ".grating-dispersion-ui .gd-note{font-size:.75em;opacity:.75}" +
    // compact tables also inside the MkDocs Material theme, which pads its own tables generously
    ".md-typeset .grating-dispersion-ui table:not([class]){font-size:.7rem;display:table;border:none}.md-typeset .grating-dispersion-ui table:not([class]) td{padding:.15em .8em .15em 0;border:none}";

  // as PlaneGrating::calcCfactor in RAY-UI: cff and the sign of the order belong together
  // (cff > 1 inside order m > 0, cff < 1 outside order m < 0). Editing cff flips the sign of m,
  // editing m replaces cff by 1/cff.
  // cff = 1 means the zero order: m is set to 0 and remembered; leaving cff = 1 brings it back with the
  // sign of the new side, as PlaneGrating::calcCfactor (m_orderDiffractionSaved). m = 0 entered sets cff = 1.
  function cffOrderLink(key, inputs, mem) {
    var c = parseFloat(inputs.cff.value), m = Math.round(parseFloat(inputs.m.value));
    mem = mem || {};
    if (!(c > 0) || !isFinite(m)) return;
    var neutral = Math.abs(c - 1) < 1e-12;
    if (key === "cff" && neutral) { if (m !== 0) mem.mSaved = m; inputs.m.value = 0; return; }
    if (key === "cff" && m === 0) { inputs.m.value = (c > 1 ? 1 : -1) * Math.abs(mem.mSaved || 1); return; }
    if (key === "m" && m === 0) { if (!neutral) mem.cffSaved = c; inputs.cff.value = 1; return; }
    if (key === "m") mem.mSaved = m;
    if (key === "m" && neutral) { var cs = mem.cffSaved || 2; cs = cs > 1 ? cs : 1 / cs; inputs.cff.value = m > 0 ? cs : +(1 / cs).toFixed(6); return; }
    if (m === 0 || neutral) return;
    if (key === "cff" && ((c < 1 && m > 0) || (c > 1 && m < 0))) inputs.m.value = -m;
    if (key === "m" && ((c < 1 && m > 0) || (c > 1 && m < 0))) inputs.cff.value = +(1 / c).toFixed(6);
  }

  // α_n, β_n (degrees, RAY-UI to the normal) -> λ, E and cff for the free SX700 widgets
  function freeFromNormal(v, al, be) {
    v.y0 = Math.max(0.1, v.y0); v.xray = true;
    var ar = al * DEG, br = be * DEG;
    if (!(al >= 0 && al < 90) || !(be > -90 && be < 90)) { v.invalid = "α muss in [0°, 90°) und β in (−90°, 90°) liegen."; return v; }
    // as RAY-UI: the side (sign of m) follows from the angles, cff > 1 inside order, cff < 1 outside
    var sab = Math.sin(ar) + Math.sin(br), mem = v.mem || {};
    v.thRange = [1.5, 10];
    if (Math.abs(sab) < 1e-12) {                  // β = −α: zero order, as RAY-UI m = 0 and cff = 1
      if (v.m !== 0) mem.mSaved = v.m;
      v.m = 0; v.syncInputs = { m: 0 }; v.cff = 1; v.zero = true; v.alpha0 = ar; v.lambda = HC / 200;
      if (!(ar > 0)) { v.invalid = "α = 0: senkrechter Einfall."; }
      return v;
    }
    if (v.m === 0) { v.m = Math.sign(sab) * Math.abs(mem.mSaved || 1); v.syncInputs = { m: v.m }; }
    if (Math.sign(sab) !== Math.sign(v.m)) { v.m = -v.m; v.syncInputs = { m: v.m }; }
    mem.mSaved = v.m;
    var lam = sab / (v.m * v.N * 1e-6);
    if (!(lam > 0) || v.m === 0) { v.invalid = v.m === 0 ? "m = 0: keine Dispersion." : "sin α + sin β = 0 (nullte Ordnung, β = −α)."; return v; }
    v.cff = Math.cos(br) / Math.cos(ar); v.lambda = lam; v.E = HC / lam;
    v.thRange = [1.5, 10];
    if (Math.abs(v.cff - 1) < 1e-9) { v.invalid = "cff = 1 (Spiegelreflex, keine Dispersion)."; return v; }
    var chk = sxAngles(v, lam);
    if (!chk || Math.abs(chk.alpha - ar) > 1e-6) { v.invalid = "Für diese Kombination liefert die SX700-Lösung (PGMFOC) einen anderen Zweig; α > 90° − θ oder Vorzeichen von m prüfen."; return v; }
    return v;
  }

  // fixed-cff SX700 widgets: zero order keeps the last α (RAY-UI applyZeroOrderAngularConfiguration)
  // frame of the picture in the zero order: that of the last order and cff, so the scale stays put
  function frameOf(p) {
    if (!p.zero || !p.frame) return p;
    var q = {}; Object.keys(p).forEach(function (k) { q[k] = p[k]; });
    q.m = p.frame.m; q.cff = p.frame.cff; q.zero = false; return q;
  }
  function zeroPrep(v) {
    var mem = v.mem || {};
    if (v.m === 0 || Math.abs(v.cff - 1) < 1e-12) {
      if (v.m !== 0) mem.mSaved = v.m;
      v.m = 0; v.cff = 1; v.zero = true; v.syncInputs = { m: 0, cff: 1 };
      var d = sxAngles({ m: 1, cff: 2, N: v.N }, v.lambda);
      v.alpha0 = mem.alpha !== undefined ? mem.alpha : d ? d.alpha : 80 * DEG;
      v.frame = mem.frame || { m: 1, cff: 2 };
    } else { var g = sxAngles(v, v.lambda); if (g) mem.alpha = g.alpha; mem.frame = { m: v.m, cff: v.cff }; }
    return v;
  }

  var KINDS = {
    "grating-dispersion": {
      fields: [["N", "n", 1200, 1, 1, 10000], ["m", "m", 1, 1, -10, 10], ["alpha", "alpha", 75, 0.1, 0, 89.9],
        ["lambda", "lambda", 500, 1, 380, 720], ["slit", "slit", 100, 1, 0.1, 10000], ["distance", "distance", 50, 1, 1, 100000]],
      svg: buildSVG, res: resultsHTML,
      clamp: function (v) { v.alpha = Math.min(89.9, Math.max(0, v.alpha)); return v; }
    },
    "grating-sx700": {
      fields: [["N", "n", 600, 1, 1, 10000], ["m", "m", 1, 1, -10, 10], ["cff", "cff", 2, 0.01, 0.01, 100],
        ["y0", "y0", 10, 0.1, 0.1, 1000], ["a1", "a1", 33.5, 0.1, 0.01, 89], ["a2", "a2", 38.5, 0.1, 0.01, 89], ["a3", "a3", 43.5, 0.1, 0.01, 89],
        ["lambda", "lambda", 500, 1, 380, 720], ["slit", "slit", 100, 1, 0.1, 10000], ["distance", "distance", 50, 1, 1, 100000]],
      svg: buildSX, res: resultsSX, onInput: cffOrderLink,
      clamp: function (v) { v.cff = Math.max(0.01, v.cff); v.y0 = Math.max(0.1, v.y0); return zeroPrep(v); }
    },
    "grating-sx700-xray": {
      fields: [["N", "n", 600, 1, 1, 10000], ["m", "m", 1, 1, -10, 10], ["cff", "cff", 2, 0.01, 0.01, 100],
        ["y0", "y0", 14, 0.1, 0.1, 1000], ["a1", "a1", 2.2, 0.1, 0.01, 89], ["a2", "a2", 4, 0.1, 0.01, 89], ["a3", "a3", 7.5, 0.1, 0.01, 89],
        ["E", "e", 200, 1, 50, 700], ["slit", "slit", 20, 1, 0.1, 10000], ["distance", "distance", 5000, 10, 1, 100000]],
      slider: { key: "E", min: 50, max: 700 },
      boxes: [["trueScale", "truescale", false]],
      svg: buildSXX, res: resultsSXX, onInput: cffOrderLink,
      clamp: function (v) { v.cff = Math.max(0.01, v.cff); v.y0 = Math.max(0.1, v.y0); v.E = Math.min(700, Math.max(50, v.E)); v.lambda = HC / v.E; v.xray = true; return zeroPrep(v); }
    },
    "grating-sx700-free": {
      // α, β entered either as grazing angles (90° − α, 90° + β) or to the normal (RAY-UI α, β)
      fields: [["N", "n", 600, 1, 1, 10000], ["m", "m", 1, 1, -10, 10], ["al", "alpha", 2.85, 0.001, -90, 90], ["be", "beta", 5.707, 0.001, -90, 90],
        ["y0", "y0", 14, 0.1, 0.1, 1000], ["a1", "a1", 2.2, 0.1, 0.01, 89], ["a2", "a2", 4, 0.1, 0.01, 89], ["a3", "a3", 7.5, 0.1, 0.01, 89],
        ["slit", "slit", 20, 1, 0.1, 10000], ["distance", "distance", 5000, 10, 1, 100000]],
      slider: false,
      sliders: ["al", "be"],
      sliderRange: function (key, st) {
        if (st.grazing) return key === "al" ? [0.5, 15, 0.01] : [0.5, 25, 0.01];
        return key === "al" ? [75, 89.5, 0.01] : [-89.5, -65, 0.01];
      },
      boxes: [["grazing", "grazing", true], ["trueScale", "truescale", false]],
      labels: function (st, lang) {
        var de = lang === "de";
        return st.grazing ? { al: "α<sub>g</sub> = 90° − α<sub>n</sub> [°]", be: "β<sub>g</sub> = 90° + β<sub>n</sub> [°]" }
          : { al: "α<sub>n</sub> [°]", be: "β<sub>n</sub> [°]" };
      },
      onBox: function (key, on, inputs) {
        if (key !== "grazing") return;
        var a = parseFloat(inputs.al.value), b = parseFloat(inputs.be.value);
        if (!isFinite(a) || !isFinite(b)) return;
        // grazing -> normal: α = 90 − g_α, β = g_β − 90; and back
        var na = on ? 90 - a : 90 - a, nb = on ? b + 90 : b - 90;
        inputs.al.value = +na.toFixed(4); inputs.be.value = +nb.toFixed(4);
      },
      svg: buildFree, res: resultsFree,
      clamp: function (v) { return freeFromNormal(v, v.grazing ? 90 - v.al : v.al, v.grazing ? v.be - 90 : v.be); }
    },
    "grating-sx700-beta2theta": {
      // β and the deviation entered as in RAY-UI EM_FREE_BETA_2THETA: to the normal β_n and 2θ_n = α_n − β_n,
      // or to the surface β_g = 90° + β_n and 2θ_g = 180° − 2θ_n (= α_g + β_g)
      fields: [["N", "n", 600, 1, 1, 10000], ["m", "m", 1, 1, -10, 10], ["be", "beta", 5.707, 0.001, -90, 90], ["dv", "dev", 8.557, 0.001, 0, 180],
        ["y0", "y0", 14, 0.1, 0.1, 1000], ["a1", "a1", 2.2, 0.1, 0.01, 89], ["a2", "a2", 4, 0.1, 0.01, 89], ["a3", "a3", 7.5, 0.1, 0.01, 89],
        ["slit", "slit", 20, 1, 0.1, 10000], ["distance", "distance", 5000, 10, 1, 100000]],
      slider: false,
      sliders: ["be", "dv"],
      sliderRange: function (key, st) {
        if (st.grazing) return key === "be" ? [0.5, 25, 0.01] : [1, 40, 0.01];
        return key === "be" ? [-89.5, -65, 0.01] : [140, 179, 0.01];
      },
      boxes: [["grazing", "grazing", true], ["trueScale", "truescale", false]],
      labels: function (st, lang) {
        var de = lang === "de";
        return st.grazing ? { be: "β<sub>g</sub> [°]", dv: "2θ<sub>g</sub> = α<sub>g</sub> + β<sub>g</sub> [°]" }
          : { be: "β<sub>n</sub> [°]", dv: "2θ<sub>n</sub> = α<sub>n</sub> − β<sub>n</sub> [°]" };
      },
      onBox: function (key, on, inputs) {
        if (key !== "grazing") return;
        var b = parseFloat(inputs.be.value), d = parseFloat(inputs.dv.value);
        if (!isFinite(b) || !isFinite(d)) return;
        // as PlaneGrating::calcDeviationAngle: β_g = 90° + β_n, 2θ_g = 180° − 2θ_n
        inputs.be.value = +(on ? b + 90 : b - 90).toFixed(4); inputs.dv.value = +(180 - d).toFixed(4);
      },
      svg: buildFree, res: resultsFree,
      clamp: function (v) {
        var be = v.grazing ? v.be - 90 : v.be, dev = v.grazing ? 180 - v.dv : v.dv;
        return freeFromNormal(v, dev + be, be);
      }
    },
    "grating-cdm": {
      fields: [["N", "n", 1200, 1, 1, 10000], ["m", "m", 1, 1, -10, 10], ["dev", "dev", 90, 0.1, 0.1, 179.9],
        ["lambda", "lambda", 500, 1, 380, 720], ["slit", "slit", 100, 1, 0.1, 10000], ["distance", "distance", 50, 1, 1, 100000]],
      svg: buildCDM, res: resultsCDM,
      clamp: function (v) { v.dev = Math.min(179.9, Math.max(0.1, v.dev)); return v; }
    }
  };
  T.de.dev = "Ablenkwinkel 2θ = α − β [°]"; T.en.dev = "Deviation 2θ = α − β [°]";
  T.de.next = "weitere Ordnungen transparent:"; T.en.next = "other orders, transparent:";
  T.de.cff = "cff = cos β / cos α"; T.en.cff = "cff = cos β / cos α";
  T.de.trueScale = "maßstabsgetreu (ohne Überhöhung)"; T.en.trueScale = "true scale (not stretched)";
  T.de.grazing = "Winkel als Streifwinkel (sonst zur Normalen)"; T.en.grazing = "angles as grazing angles (else to the normal)";
  T.de.E = "Energie E [eV]"; T.en.E = "Energy E [eV]";
  T.de.y0 = "Versatz Y0 = 2b [mm]"; T.en.y0 = "Offset Y0 = 2b [mm]";
  T.de.a1 = "Kalibrierung α1 [°]"; T.en.a1 = "calibration α1 [°]"; T.de.a2 = "α2 [°]"; T.en.a2 = "α2 [°]"; T.de.a3 = "α3 [°]"; T.en.a3 = "α3 [°]";

  function mount(el, kind) {
    if (el.dataset.gdMounted) return;
    el.dataset.gdMounted = "1";
    var K = KINDS[kind], lang = el.dataset.lang || "en", t = T[lang] || T.de;
    if (!document.getElementById("gd-style")) {
      var st = document.createElement("style"); st.id = "gd-style"; st.textContent = CSS; document.head.appendChild(st);
    }
    el.classList.add("grating-dispersion-ui");
    var ctr = document.createElement("div"); ctr.className = "gd-controls";
    var inputs = {}, mem = {};
    K.fields.forEach(function (f) {
      var lab = document.createElement("label"), capF = document.createElement("span"); capF.className = "gd-cap"; capF.textContent = t[f[0]] || f[0]; lab.appendChild(capF);
      var inp = document.createElement("input");
      inp.type = "number"; inp.step = f[3]; inp.min = f[4]; inp.max = f[5];
      inp.value = el.dataset[f[1]] !== undefined ? el.dataset[f[1]] : f[2];
      inp.addEventListener("input", function () { if (K.onInput) K.onInput(f[0], inputs, mem); draw(); });
      lab.appendChild(inp); ctr.appendChild(lab); inputs[f[0]] = inp;
    });
    // wavelength slider, kept in step with the number field
    var sk = K.slider === false ? null : (K.slider || { key: "lambda", min: 380, max: 720 }), si = sk && inputs[sk.key], sl = null;
    if (sk) {
      sl = document.createElement("input");
      sl.type = "range"; sl.min = sk.min; sl.max = sk.max; sl.step = sk.step || 1; sl.value = si.value; sl.className = "gd-slider";
      sl.setAttribute("aria-label", t[sk.key]);
      sl.addEventListener("input", function () { si.value = sl.value; draw(); });
      si.addEventListener("input", function () { sl.value = si.value; });
    }
    // one checkbox per order |m| = 1, 2, 3; the box of the order entered above is fixed (drawn opaque)
    var ob = document.createElement("span"); ob.className = "gd-check";
    ob.appendChild(document.createTextNode(t.next));
    var m0 = Math.round(parseFloat(inputs.m.value)) || 1;
    var startOrders = (el.dataset.orders !== undefined ? el.dataset.orders : String(m0 < 0 ? -2 : 2)).split(/[ ,;]+/).filter(function (x) { return x !== ""; }).map(Number);
    var ORD = [-3, -2, -1, 1, 2, 3];
    var cbs = ORD.map(function (k) {
      var lb = document.createElement("label"), cb = document.createElement("input");
      cb.type = "checkbox"; cb.checked = startOrders.indexOf(k) >= 0; cb.addEventListener("change", draw);
      lb.appendChild(cb); lb.appendChild(document.createTextNode(" " + (k < 0 ? "−" + (-k) : "+" + k)));
      ob.appendChild(document.createTextNode(" ")); ob.appendChild(lb);
      return cb;
    });
    inputs.m.addEventListener("input", draw);
    ctr.appendChild(ob);
    // extra on/off options of a widget kind: [key, data attribute, default]
    var boxes = {};
    (K.boxes || []).forEach(function (b) {
      var lb = document.createElement("label"), cb = document.createElement("input");
      lb.className = "gd-check"; cb.type = "checkbox";
      cb.checked = el.dataset[b[1]] !== undefined ? el.dataset[b[1]] !== "0" && el.dataset[b[1]] !== "false" : b[2];
      cb.addEventListener("change", function () { if (K.onBox) K.onBox(b[0], cb.checked, inputs); relabel(); draw(); });
      lb.appendChild(cb); lb.appendChild(document.createTextNode(" " + t[b[0]])); ctr.appendChild(lb);
      boxes[b[0]] = cb;
    });
    // extra sliders, one per field named in K.sliders, each with its caption
    var extra = (K.sliders || []).map(function (key) {
      var wrap = document.createElement("div"), cap = document.createElement("div"), sl2 = document.createElement("input");
      wrap.className = "gd-slider-row"; cap.className = "gd-slider-cap"; sl2.type = "range"; sl2.className = "gd-slider";
      sl2.addEventListener("input", function () { inputs[key].value = sl2.value; draw(); });
      inputs[key].addEventListener("input", function () { sl2.value = inputs[key].value; });
      wrap.appendChild(cap); wrap.appendChild(sl2);
      return { key: key, sl: sl2, cap: cap, wrap: wrap };
    });
    // field labels that depend on a box (e.g. angles to the normal or grazing)
    function relabel() {
      if (!K.labels) return;
      var st = {}; Object.keys(boxes).forEach(function (k) { st[k] = boxes[k].checked; });
      var lb = K.labels(st, lang);
      Object.keys(lb).forEach(function (k) { if (inputs[k]) inputs[k].parentNode.querySelector(".gd-cap").innerHTML = lb[k]; });
      extra.forEach(function (x) {
        var r = K.sliderRange(x.key, st); x.sl.min = r[0]; x.sl.max = r[1]; x.sl.step = r[2];
        x.cap.innerHTML = lb[x.key] || x.key; x.sl.value = inputs[x.key].value;
      });
    }
    relabel();
    var fig = document.createElement("div"), res = document.createElement("div");
    el.appendChild(ctr); if (sl) el.appendChild(sl); extra.forEach(function (x) { el.appendChild(x.wrap); }); el.appendChild(fig); el.appendChild(res);
    function num(k, def) { var v = parseFloat(inputs[k].value); return isFinite(v) ? v : def; }
    function draw() {
      var v = {};
      K.fields.forEach(function (f) { v[f[0]] = num(f[0], f[2]); });
      v.N = Math.max(1, v.N); v.m = Math.round(v.m); if (v.lambda !== undefined) v.lambda = Math.min(720, Math.max(380, v.lambda));
      v.slit = Math.max(0.001, v.slit); v.distance = Math.max(0.001, v.distance);
      Object.keys(boxes).forEach(function (k) { v[k] = boxes[k].checked; });
      v.mem = mem;
      v = K.clamp(v);
      if (v.syncInputs) Object.keys(v.syncInputs).forEach(function (k) { if (inputs[k]) inputs[k].value = v.syncInputs[k]; });
      var am = Math.abs(v.m);
      v.orders = [];
      cbs.forEach(function (cb, i) {
        var k = ORD[i], own = k === v.m;
        cb.disabled = own; cb.parentNode.title = own ? (lang === "de" ? "eingestellte Ordnung, deckend" : "order entered above, opaque") : "";
        cb.parentNode.style.opacity = own ? "0.5" : "";
        if (cb.checked && !own) v.orders.push(k);
      });
      fig.innerHTML = K.svg(v, lang);
      res.innerHTML = K.res(v, lang);
    }
    draw();
  }

  function mountAll() {
    Object.keys(KINDS).forEach(function (k) { document.querySelectorAll("." + k).forEach(function (el) { mount(el, k); }); });
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { buildSVG: buildSVG, compute: compute, resultsHTML: resultsHTML, buildCDM: buildCDM, computeCDM: computeCDM, resultsCDM: resultsCDM, buildSX: buildSX, computeSX: computeSX, resultsSX: resultsSX, buildSXX: buildSXX, resultsSXX: resultsSXX, buildFree: buildFree, resultsFree: resultsFree };
  } else {
    // mkdocs-material with instant loading re-renders pages without a reload
    if (window.document$ && window.document$.subscribe) window.document$.subscribe(mountAll);
    else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountAll);
    else mountAll();
  }
})();
