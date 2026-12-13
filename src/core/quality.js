/**
 * Adaptive Quality detection for smooth 60 FPS across Desktop GPU, Office iGPU, and Mobile.
 * Selects grass density, MSAA samples, shadow resolution, DPR cap, raindrop count,
 * and post-processing tap count based on device hardware & GPU renderer string.
 */
export function detectQualityProfile(glContext) {
  const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isCoarsePointer = matchMedia('(pointer: coarse)').matches;
  const isSmallScreen = Math.min(innerWidth, innerHeight) < 720;
  const cores = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory || 8;

  let rendererInfo = '';
  try {
    const ext = glContext?.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      rendererInfo = String(glContext.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '').toLowerCase();
    }
  } catch {
    // Ignore restricted debug renderer info
  }

  const isSoftwareGpu = /swiftshader|llvmpipe|software|basic render/.test(rendererInfo);
  const isIntegratedOrMobileGpu = /intel|uhd|iris|mali|adreno|powervr|apple gpu/.test(rendererInfo);
  const isMobile = isCoarsePointer || isSmallScreen;

  let tier = 'high';
  if (isSoftwareGpu || (isMobile && (cores <= 4 || memory <= 4))) {
    tier = 'low';
  } else if (isMobile || isIntegratedOrMobileGpu || cores <= 4 || memory <= 4) {
    tier = 'medium';
  }

  const profiles = {
    high: {
      tier: 'high',
      grassCount: 26600,
      msaaSamples: 4,
      shadowSize: 2048,
      maxDpr: 2,
      pixelBudget: 32e5,
      postTaps: 16,
      rainCount: 2400,
      reflectionScale: 0.65,
      poolScale: 0.82,
    },
    medium: {
      tier: 'medium',
      grassCount: 15000,
      msaaSamples: 2,
      shadowSize: 1024,
      maxDpr: 1.5,
      pixelBudget: 21e5,
      postTaps: 12,
      rainCount: 1500,
      reflectionScale: 0.55,
      poolScale: 0.72,
    },
    low: {
      tier: 'low',
      grassCount: 8500,
      msaaSamples: 0,
      shadowSize: 1024,
      maxDpr: 1.15,
      pixelBudget: 12e5,
      postTaps: 8,
      rainCount: 900,
      reflectionScale: 0.45,
      poolScale: 0.6,
    },
  };

  return {
    ...profiles[tier],
    isMobile,
    prefersReducedMotion,
  };
}
