/**
 * Moonskai Adaptive Quality Scaler (v0.4)
 * Switches cleanly between Ultra, High, and Mobile tiers (pixelRatio, bloom, shadow bias)
 * so games stay silky on both flagship desktops and mobile phones (S26/S27/S28).
 */
export function createQualityScaler(renderer, bloomPass = null) {
  let currentTier = (window.innerWidth < 768) ? 'mobile' : 'high';

  const TIERS = {
    ultra: { maxDpr: 2.0, bloom: true, bloomStrength: 0.48 },
    high: { maxDpr: 1.5, bloom: true, bloomStrength: 0.42 },
    mobile: { maxDpr: 1.15, bloom: true, bloomStrength: 0.28 }
  };

  function apply(tierName) {
    const cfg = TIERS[tierName] || TIERS.high;
    currentTier = tierName;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.maxDpr));
    if (bloomPass) {
      bloomPass.enabled = cfg.bloom;
      bloomPass.strength = cfg.bloomStrength;
    }
    return currentTier;
  }

  function cycle() {
    const order = ['ultra', 'high', 'mobile'];
    const next = order[(order.indexOf(currentTier) + 1) % order.length];
    return apply(next);
  }

  apply(currentTier);
  return { apply, cycle, get tier() { return currentTier; } };
}
