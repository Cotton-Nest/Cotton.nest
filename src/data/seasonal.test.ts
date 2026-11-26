import {
  SeasonalCampaign,
  SeasonalConfig,
  SeasonalItemDiscount,
  SEASONAL_ANIMATION_OPTIONS,
  SEASONAL_ANIMATION_INTENSITIES,
  INITIAL_DIWALI_CAMPAIGN_ID,
  parseIstDateTimeToMs,
  formatEpochToIstInput,
  formatIstDateTimeDisplay,
  formatCustomerOfferEndsDisplay,
  evaluateCampaignLifecycleStatus,
  normalizeSeasonalCampaign,
  normalizeSeasonalConfig,
  getActiveCampaigns,
  getNavbarCampaigns,
  autoDisableExpiredCampaigns,
  resolveValidSeasonalPriceForProduct,
  sanitizeSeasonalConfigForFirestore,
  isCampaignAnimationEnabled,
  resolveCampaignAnimationEffect,
  resolveCampaignAnimationIntensity,
  getCampaignAnimationSummary,
} from './seasonal';
import { BEDSHEETS_CATALOG } from './products';

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

function createDraftCampaign(name: string): SeasonalCampaign {
  return normalizeSeasonalCampaign({
    id: `camp-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    name,
    navTitle: name,
    heading: name,
    enabled: false,
    showInNavbar: true,
    items: [],
  });
}

function runSeasonalTests() {
  console.log('Running Cotton Nest Multi-Campaign Seasonal Page & Festive Deals Tests...');

  // 1. Existing Campaign Preservation: 25-bedsheet Diwali Fest legacy Firestore document
  const twentyFiveItems: SeasonalItemDiscount[] = Array.from({ length: 25 }, (_, idx) => ({
    productId: `bedsheet-${idx + 1}`,
    discountPrice: 1299 + idx * 10,
    discountPercentage: 25,
    customBadge: idx % 2 === 0 ? 'Diwali Dhamaka' : 'Festive Pick',
  }));

  const legacyFirestoreDoc: Partial<SeasonalConfig> = {
    name: 'Diwali Fest',
    badge: 'Diwali Dhamaka',
    tagline: 'Exclusive Festive Savings - 100% Pure Combed Cotton Bedsheets',
    description: 'Celebrate the season with handcrafted pure cotton bedsheets.',
    discountLabel: 'Up to 35% OFF',
    bannerNotice: '🪔 Happy Diwali! Special Celebratory Prices',
    enabled: true,
    showFestivalSwitcher: false,
    items: twentyFiveItems,
    updatedAt: 1730000000000,
  };

  const migratedConfig = normalizeSeasonalConfig(legacyFirestoreDoc);
  assert(Array.isArray(migratedConfig.campaigns), 'Migrated config should contain campaigns array');
  assert(migratedConfig.campaigns!.length === 1, 'Legacy config should migrate to 1 campaign');

  const diwaliCampaign = migratedConfig.campaigns![0];
  assert(diwaliCampaign.id === INITIAL_DIWALI_CAMPAIGN_ID, 'Migrated campaign should retain INITIAL_DIWALI_CAMPAIGN_ID');
  assert(diwaliCampaign.name === 'Diwali Fest', 'Migrated campaign name should be Diwali Fest');
  assert(diwaliCampaign.items.length === 25, 'All 25 selected bedsheets must be preserved in Diwali Fest');
  assert(
    diwaliCampaign.items[0].productId === 'bedsheet-1' && diwaliCampaign.items[0].discountPrice === 1299,
    'First bedsheet discount price must be preserved'
  );
  assert(
    diwaliCampaign.items[24].productId === 'bedsheet-25' && diwaliCampaign.items[24].discountPrice === 1539,
    '25th bedsheet discount price must be preserved'
  );
  console.log('✓ Test 1 Passed: Legacy 25-bedsheet Diwali Fest campaign preserved without data loss.');

  // 2. IST Date & Time Parsing & Formatting + Customer-Facing "Offer Ends:" Display
  const istString = '2026-11-10T18:30';
  const parsedMs = parseIstDateTimeToMs(istString);
  assert(parsedMs !== null, 'Valid IST datetime string should parse to epoch ms');
  const roundTripIst = formatEpochToIstInput(parsedMs!);
  assert(roundTripIst === istString, `Expected round-trip IST input ${istString}, got ${roundTripIst}`);
  const formattedDisplay = formatIstDateTimeDisplay(istString);
  assert(formattedDisplay.includes('IST'), `Formatted display should include IST: ${formattedDisplay}`);

  const customerOfferEnds = formatCustomerOfferEndsDisplay({
    startDateIst: '2026-11-26T17:51',
    endDateIst: '2026-11-27T00:00',
  });
  assert(
    customerOfferEnds === 'Offer Ends: 27 Nov 2026, 12:00 AM IST' &&
      !customerOfferEnds.includes('→') &&
      !customerOfferEnds.includes('26 Nov'),
    `Expected "Offer Ends: 27 Nov 2026, 12:00 AM IST" without start date or arrow, got "${customerOfferEnds}"`
  );
  assert(
    formatCustomerOfferEndsDisplay({ startDateIst: '2026-11-26T17:51', endDateIst: '' }) === '',
    'Customer offer ends display must be empty when no endDateIst is configured'
  );
  console.log('✓ Test 2 Passed: Exact IST date/time parsing and customer-facing "Offer Ends:" display verified.');

  // 3. Creating & Customising New Campaigns + Custom Product Arrangement
  const summerCampaign = createDraftCampaign('Summer Cotton Fiesta');
  assert(
    isCampaignAnimationEnabled(summerCampaign) === false,
    'Animation must be disabled by default for newly created custom campaigns'
  );
  summerCampaign.navTitle = 'Summer Sale';
  summerCampaign.heading = 'Cool Breathable Percale Cotton for Indian Summers';
  summerCampaign.description = 'Up to 30% OFF on 100% pure combed cotton king and queen bedsheets.';
  summerCampaign.bannerImage = 'https://res.cloudinary.com/demo/image/upload/summer_banner.jpg';
  summerCampaign.backgroundColor = '#FFFDF9';
  summerCampaign.textColor = '#2C2420';
  summerCampaign.buttonColor = '#70252D';
  summerCampaign.buttonTextColor = '#FFFFFF';
  summerCampaign.animationType = 'none';
  summerCampaign.enabled = true;
  summerCampaign.showInNavbar = true;
  summerCampaign.items = [
    { productId: 'bedsheet-2', discountPrice: 1399, discountPercentage: 30, customBadge: 'Summer Pick', sortOrder: 1 },
    { productId: 'bedsheet-1', discountPrice: 1199, discountPercentage: 35, customBadge: 'Cool Cotton', sortOrder: 0 },
  ];

  const multiConfig = normalizeSeasonalConfig({
    ...migratedConfig,
    campaigns: [diwaliCampaign, summerCampaign],
  });

  assert(multiConfig.campaigns!.length === 2, 'Should support multiple campaigns simultaneously');
  const savedSummer = multiConfig.campaigns!.find((c) => c.id === summerCampaign.id)!;
  assert(
    savedSummer.items[0].productId === 'bedsheet-1' && savedSummer.items[1].productId === 'bedsheet-2',
    'Custom product arrangement (sortOrder) should sort bedsheet-1 first and bedsheet-2 second'
  );
  console.log('✓ Test 3 Passed: Campaign creation, customisation, and custom product arrangement verified.');

  // 4. Multiple Active Campaigns & Storefront Navbar Selection
  const thirdCampaign: SeasonalCampaign = {
    ...createDraftCampaign('Monsoon Flash Sale'),
    enabled: true,
    showInNavbar: false, // Active via link/switcher, hidden from top navbar
    items: [{ productId: 'bedsheet-3', discountPrice: 1450, discountPercentage: 20, sortOrder: 0 }],
  };

  const threeCampaignConfig = normalizeSeasonalConfig({
    ...multiConfig,
    campaigns: [diwaliCampaign, savedSummer, thirdCampaign],
  });

  const activeList = getActiveCampaigns(threeCampaignConfig);
  const navbarList = getNavbarCampaigns(threeCampaignConfig);
  assert(activeList.length === 3, `Expected 3 simultaneously active campaigns, got ${activeList.length}`);
  assert(navbarList.length === 2, `Expected 2 navbar-visible campaigns, got ${navbarList.length}`);
  assert(
    navbarList.some((c) => c.name === 'Diwali Fest') && navbarList.some((c) => c.navTitle === 'Summer Sale'),
    'Navbar campaigns should include Diwali Fest and Summer Sale'
  );
  console.log('✓ Test 4 Passed: Multiple active campaigns and independent storefront navbar controls verified.');

  // 5. IST Start/End Date Validity & Automatic Expiry Disabling
  const nowMs = parseIstDateTimeToMs('2026-11-15T12:00')!;
  const expiredCampaign: SeasonalCampaign = {
    ...createDraftCampaign('Expired Pre-Diwali Preview'),
    enabled: true,
    showInNavbar: true,
    startDateIst: '2026-11-01T00:00',
    endDateIst: '2026-11-10T23:59',
    items: [{ productId: 'bedsheet-1', discountPrice: 999, discountPercentage: 50 }],
  };

  const scheduledCampaign: SeasonalCampaign = {
    ...createDraftCampaign('Upcoming Christmas Edit'),
    enabled: true,
    showInNavbar: true,
    startDateIst: '2026-12-20T00:00',
    endDateIst: '2026-12-31T23:59',
    items: [{ productId: 'bedsheet-2', discountPrice: 1250, discountPercentage: 30 }],
  };

  const expiredEval = evaluateCampaignLifecycleStatus(expiredCampaign, nowMs);
  assert(expiredEval.status === 'expired' && !expiredEval.isLive, 'Campaign past endDateIst must evaluate as expired');

  const scheduledEval = evaluateCampaignLifecycleStatus(scheduledCampaign, nowMs);
  assert(
    scheduledEval.status === 'scheduled' && !scheduledEval.isLive,
    'Future campaign before startDateIst must evaluate as scheduled'
  );

  const expiryCheckResult = autoDisableExpiredCampaigns(
    {
      ...threeCampaignConfig,
      campaigns: [diwaliCampaign, expiredCampaign],
    },
    nowMs
  );
  assert(expiryCheckResult.changed === true, 'autoDisableExpiredCampaigns should detect expired enabled campaign');
  const autoDisabled = expiryCheckResult.config.campaigns!.find((c) => c.id === expiredCampaign.id)!;
  assert(autoDisabled.enabled === false, 'Expired campaign must be automatically disabled');
  console.log('✓ Test 5 Passed: IST validity windows, scheduled state, and automatic expiry disabling verified.');

  // 6. Checkout Seasonal Price Validation & Firebase Payload Sanitization
  const sampleCatalogProduct = BEDSHEETS_CATALOG[0];
  const checkoutTestConfig = normalizeSeasonalConfig(
    {
      ...threeCampaignConfig,
      campaigns: [
        {
          ...diwaliCampaign,
          enabled: true,
          items: [
            {
              productId: sampleCatalogProduct.id,
              discountPrice: 1349,
              discountPercentage: 30,
              customBadge: 'Diwali Deal',
            },
          ],
        },
        {
          ...expiredCampaign,
          enabled: true, // Past endDateIst at nowMs
          items: [
            {
              productId: sampleCatalogProduct.id,
              discountPrice: 899,
              discountPercentage: 55,
            },
          ],
        },
      ],
    },
    nowMs
  );

  // Valid active seasonal price (1349) should be honored at checkout
  const validResolved = resolveValidSeasonalPriceForProduct({
    productId: sampleCatalogProduct.id,
    catalogProduct: sampleCatalogProduct,
    seasonalConfig: checkoutTestConfig,
    claimedUnitPrice: 1349,
    nowMs,
  });
  assert(
    validResolved.isValidSeasonalOffer && validResolved.authoritativeUnitPrice === 1349,
    `Active seasonal campaign price 1349 should be honored, got ${validResolved.authoritativeUnitPrice}`
  );

  // Expired campaign price (899) or arbitrary tampered price (500) must fall back to regular catalogue price
  const tamperedResolved = resolveValidSeasonalPriceForProduct({
    productId: sampleCatalogProduct.id,
    catalogProduct: sampleCatalogProduct,
    seasonalConfig: checkoutTestConfig,
    claimedUnitPrice: 899,
    nowMs,
  });
  assert(
    !tamperedResolved.isValidSeasonalOffer && tamperedResolved.authoritativeUnitPrice === sampleCatalogProduct.price,
    `Expired campaign price 899 must fall back to regular catalogue price ${sampleCatalogProduct.price}, got ${tamperedResolved.authoritativeUnitPrice}`
  );

  // Firebase payload sanitization check
  const sanitized = sanitizeSeasonalConfigForFirestore(checkoutTestConfig, nowMs);
  const serialized = JSON.stringify(sanitized);
  assert(!serialized.includes('undefined'), 'Sanitized Firestore payload must not contain undefined');
  assert(
    sanitized.campaigns![0].items[0].productId === sampleCatalogProduct.id &&
      Object.keys(sanitized.campaigns![0].items[0]).every((k) =>
        ['productId', 'discountPrice', 'discountPercentage', 'customBadge', 'sortOrder'].includes(k)
      ),
    'Firestore seasonal items must only store lightweight productId and price override fields, never duplicate product records'
  );
  console.log('✓ Test 6 Passed: Checkout seasonal price validation and lightweight Firebase structure verified.');

  // 7. Animation Settings: 9 Independent Animations, 3 Intensities, & Per-Campaign Persistence
  assert(SEASONAL_ANIMATION_OPTIONS.length === 9, 'Must provide all 9 selectable animation effects');
  assert(SEASONAL_ANIMATION_INTENSITIES.length === 3, 'Must provide all 3 animation intensity options');

  const customBrandCamp = createDraftCampaign('Bridal Trousseau Edit');
  assert(
    isCampaignAnimationEnabled(customBrandCamp) === false &&
      getCampaignAnimationSummary(customBrandCamp) === 'No Animation (Disabled)',
    'Newly created custom campaign must have animation disabled by default'
  );

  for (const option of SEASONAL_ANIMATION_OPTIONS) {
    for (const intensity of SEASONAL_ANIMATION_INTENSITIES) {
      const configured = normalizeSeasonalCampaign({
        ...customBrandCamp,
        animationEnabled: true,
        animationType: option.id,
        animationIntensity: intensity.id,
        items: [{ productId: 'bedsheet-1', discountPrice: 1299, discountPercentage: 25 }],
      });
      assert(isCampaignAnimationEnabled(configured) === true, `Animation should be enabled for ${option.id}`);
      assert(
        resolveCampaignAnimationEffect(configured) === option.id,
        `Resolved animation effect should match ${option.id}`
      );
      assert(
        resolveCampaignAnimationIntensity(configured) === intensity.id,
        `Resolved animation intensity should match ${intensity.id}`
      );
      assert(
        configured.name === 'Bridal Trousseau Edit' &&
          configured.items.length === 1 &&
          configured.items[0].discountPrice === 1299,
        'Changing animation or intensity must not alter campaign text, bedsheets, or discounts'
      );
    }
  }

  const disabledAgain = normalizeSeasonalCampaign({
    ...customBrandCamp,
    animationEnabled: false,
    animationType: 'none',
    items: [{ productId: 'bedsheet-1', discountPrice: 1299, discountPercentage: 25 }],
  });
  assert(isCampaignAnimationEnabled(disabledAgain) === false, 'Disabling animation must turn off animation cleanly');
  assert(
    disabledAgain.items.length === 1 && disabledAgain.items[0].discountPrice === 1299,
    'Disabling animation must preserve campaign bedsheets and discount prices'
  );
  console.log('✓ Test 7 Passed: Independent Animation Settings (9 animations, 3 intensities, default disabled) verified.');

  console.log('\nALL 7 SEASONAL MULTI-CAMPAIGN & ANIMATION TEST SUITES PASSED SUCCESSFULLY!');
}

runSeasonalTests();
