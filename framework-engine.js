window.ApparelBizFramework = (() => {
  const HARAM_TOKENS = [
    'pigskin', 'porcine', 'hog bristle', 'horsehair',
    'alcohol-dye', 'alcohol dye', 'ethanol-finish', 'ethanol finish',
    'carmine', 'cochineal', 'e120', 'shellac', 'gelatin sizing'
  ];

  function scanTextForHaram(text = '') {
    const lower = String(text || '').toLowerCase();
    const hits = HARAM_TOKENS.filter(token => lower.includes(token));
    return {
      clean: hits.length === 0,
      hits
    };
  }

  function evaluateConsumerCompliance(item, opts = {}) {
    const materials = (item.materials || []).map(m => String(m).toLowerCase());
    const combined = materials.join(' ');
    const scan = scanTextForHaram(combined);
    const halalVerified = Boolean(item.halalCertId) && scan.clean;

    const modestyScore =
      (item.looseCut ? 40 : 15) +
      (item.fullCoverage ? 35 : 10) +
      (opts.profile === 'syari-loose' && item.syariCompliant ? 25 : 15);

    const ecoScore = Math.min(
      100,
      (item.biodegradable ? 35 : 0) +
        (item.recycledContentPct ? Math.min(35, Number(item.recycledContentPct) * 0.5) : 0) +
        (item.recyclingProgram ? 30 : 0)
    );

    return {
      halalVerified,
      haramExcluded: scan.clean,
      haramHits: scan.hits,
      modestyScore: Math.min(100, modestyScore),
      ecoScore
    };
  }

  function computeTrustBreakdown(supplier = {}) {
    const orderCount = Number(supplier.completedOrders ?? supplier.orderHistoryCount ?? 0);
    const tenureMonths = Number(supplier.platformTenureMonths || 0);
    const hasHistory = orderCount > 0 || tenureMonths > 0;
    const halalStatus = String(supplier.halalStatus || '').toLowerCase();
    const halalOk = Boolean(supplier.halalCertId) && halalStatus !== 'halal_pending' && halalStatus !== 'pending';
    const escrowOk = Boolean(supplier.escrowSupported);
    const onTime = hasHistory ? Number(supplier.onTimePct ?? 0) : 0;
    const rating = hasHistory ? Number(supplier.rating ?? 0) : 0;

    const historyPts = hasHistory
      ? Math.min(20, Math.round(Math.min(orderCount, 20) * 0.7 + Math.min(tenureMonths, 12) * 0.5))
      : 0;
    const halalPts = halalOk ? 25 : 0;
    const escrowPts = escrowOk ? 20 : 0;
    const onTimePts = hasHistory ? Math.round((Math.min(100, onTime) / 100) * 15) : 0;
    const ratingPts = hasHistory ? Math.round((Math.min(5, rating) / 5) * 20) : 0;

    const score = Math.max(0, Math.min(100, historyPts + halalPts + escrowPts + onTimePts + ratingPts));
    let tier = 'Low Trust (No History)';
    let badgeClass = 'trust-tier-standard';
    if (score >= 92 && halalOk && hasHistory) {
      tier = 'Platinum Trust';
      badgeClass = 'trust-tier-platinum';
    } else if (score >= 82 && hasHistory) {
      tier = 'Gold Trust';
      badgeClass = 'trust-tier-gold';
    } else if (score >= 55 && hasHistory) {
      tier = 'Developing Trust';
    }

    return {
      tier,
      score,
      badgeClass,
      halalOk,
      escrowOk,
      hasHistory,
      formula: 'History (20) + Halal Cert (25) + Escrow (20) + On-Time (15) + Rating (20)',
      reasoning: hasHistory
        ? `Calculated from ${orderCount} completed platform orders, ${tenureMonths} months tenure, ${onTime}% on-time delivery, and ${rating}/5 rating.`
        : 'Purposely low score: this manufacturer has no completed business history or verified delivery track record on the platform yet.',
      breakdown: [
        { label: 'Business History & Tenure', pts: historyPts, max: 20, detail: hasHistory ? `${orderCount} orders, ${tenureMonths} mo` : '0 orders (no history yet)' },
        { label: 'Halal Certification', pts: halalPts, max: 25, detail: halalOk ? supplier.halalCertId : 'Pending / Unverified' },
        { label: 'Escrow Protection', pts: escrowPts, max: 20, detail: escrowOk ? 'Enabled' : 'Not enabled' },
        { label: 'On-Time Delivery', pts: onTimePts, max: 15, detail: hasHistory ? `${onTime}%` : 'N/A (0 history)' },
        { label: 'Buyer Rating', pts: ratingPts, max: 20, detail: hasHistory ? `${rating}/5` : 'N/A (0 history)' }
      ]
    };
  }

  function computeTrustBadge(supplier = {}) {
    return computeTrustBreakdown(supplier);
  }


  function evaluateSupplierCredibility(supplier) {
    const sslEscrow = Boolean(supplier.sslEnabled && supplier.escrowSupported);
    const ratingScore = Math.min(100, Math.round((Number(supplier.rating || 4.5) / 5) * 70 + (sslEscrow ? 30 : 0)));
    return {
      sslEscrow,
      credibilityScore: ratingScore,
      trust: computeTrustBadge(supplier),
      kolFeedReady: Boolean(supplier.kolFeedUrl || (supplier.channels && supplier.channels.length)),
      recommendedLane: supplier.customsLane || 'cn-id-sea-lcl'
    };
  }

  function evaluateFactoryGate(factory, reqSpec = {}) {
    const moq = Number(factory.moq || 0);
    const tier = moq <= 100 ? '50-100' : moq <= 250 ? '~200' : '>=300';
    const sampleOk = Number(factory.sampleDays || 7) >= 1 && Number(factory.sampleDays || 7) <= 15;
    const bulkOk = Number(factory.bulkDays || 30) >= 15 && Number(factory.bulkDays || 30) <= 60;
    const opacityOk = Number(factory.opacityPct || 98) >= Number(reqSpec.minOpacityPct || 95);
    const certGatePassed = Boolean(factory.halalCertId && factory.ecoCertId && factory.aqlLevel === 'AQL 2.5');

    return {
      moqTier: tier,
      sampleWindowValid: sampleOk,
      bulkWindowValid: bulkOk,
      opacityOk,
      certGatePassed,
      bridgeReady: certGatePassed && opacityOk && (sampleOk || bulkOk)
    };
  }

  function generateLookbookFeed(items = []) {
    return items.map((it, i) => ({
      slot: i + 1,
      sku: it.sku || `SKU-${i + 1}`,
      title: it.name || 'Modest Capsule',
      channels: ['Instagram Reels', 'TikTok Shop', 'Lookbook PDF'],
      upcycleNote: it.upcycleGuide || 'Cold wash, line dry, eligible for brand take-back credit.'
    }));
  }

  function runFrameworkQuickCheck() {
    const profileEl = document.getElementById('fwModestyProfile');
    const excludeHaramEl = document.getElementById('fwExcludeHaram');
    const halalOnlyEl = document.getElementById('fwHalalOnly');
    const moqTierEl = document.getElementById('fwMoqTier');
    const laneEl = document.getElementById('fwCustomsLane');
    const scanInputEl = document.getElementById('fwMaterialScanInput');
    const outEl = document.getElementById('fwQuickResult');
    if (!outEl) return;

    const customText = scanInputEl ? scanInputEl.value.trim() : '';
    const materials = ['155 GSM Cey Airflow Crepe', 'Halal-compliant reactive dye'];
    if (customText) materials.push(customText);

    const res = evaluateConsumerCompliance(
      {
        materials,
        halalCertId: 'BPJPH-ID-2026',
        looseCut: true,
        fullCoverage: true,
        syariCompliant: profileEl ? profileEl.value === 'syari-loose' : true,
        biodegradable: true,
        recycledContentPct: 30,
        recyclingProgram: true
      },
      { profile: profileEl ? profileEl.value : 'syari-loose' }
    );
    const gate = evaluateFactoryGate({
      moq: moqTierEl && moqTierEl.value === '50-100' ? 80 : moqTierEl && moqTierEl.value === '~200' ? 200 : 350,
      sampleDays: 10,
      bulkDays: 30,
      opacityPct: 98,
      halalCertId: 'HALAL-CN-2026',
      ecoCertId: 'OEKO-TEX-100',
      aqlLevel: 'AQL 2.5'
    });
    const excludeOn = excludeHaramEl ? excludeHaramEl.checked : true;
    const halalOnly = halalOnlyEl ? halalOnlyEl.checked : false;
    const haramText = excludeOn
      ? (res.haramExcluded ? 'PASS (Haram materials/dyes excluded)' : `BLOCKED (${res.haramHits.join(', ')})`)
      : 'Exclusion off';
    const laneText = laneEl ? laneEl.value : 'cn-id-sea-lcl';

    outEl.style.background = !res.haramExcluded && excludeOn ? '#fdecec' : 'var(--accent-emerald-bg)';
    outEl.style.color = !res.haramExcluded && excludeOn ? '#9e2a2b' : 'var(--accent-emerald)';
    outEl.innerHTML =
      `<strong>Halal Filter:</strong> ${halalOnly ? 'Verified Only' : 'All'} &nbsp;|&nbsp; ` +
      `<strong>Modesty:</strong> ${res.modestyScore}/100 &nbsp;|&nbsp; ` +
      `<strong>Haram Engine:</strong> ${haramText} &nbsp;|&nbsp; ` +
      `<strong>Eco:</strong> ${res.ecoScore}/100 &nbsp;|&nbsp; ` +
      `<strong>Factory Gate:</strong> ${gate.certGatePassed ? 'AQL 2.5 + Certs Passed' : 'Pending'} (${gate.moqTier} pcs, ${laneText})`;

    if (typeof window.renderPartners === 'function') {
      window.renderPartners();
    }
  }

  return {
    HARAM_TOKENS,
    scanTextForHaram,
    evaluateConsumerCompliance,
    computeTrustBadge,
    computeTrustBreakdown,
    evaluateSupplierCredibility,
    evaluateFactoryGate,
    generateLookbookFeed,
    runFrameworkQuickCheck
  };
})();
