import { NoToneMapping, type ToneMapping } from 'three';
import type { QualityTierName } from '../../../config/quality.config';
import { worldConfig, type WorldPostEffectId } from '../../../config/world.config';

export interface WorldPostPlan {
  readonly tier: QualityTierName;
  readonly rendererToneMapping: ToneMapping;
  readonly exposure: number;
  readonly toneMappingMode: 'ACES_FILMIC';
  readonly enableNormalPass: boolean;
  readonly effects: readonly WorldPostEffectId[];
  readonly multisampling: number;
  readonly renderPriority: number;
}

/**
 * Resolves the exact ordered post-processing pipeline for a quality tier.
 * Guarantees tone mapping (`ACES_FILMIC`) is applied in the post stack exactly once
 * as the LAST step, with renderer `toneMapping` set to `NoToneMapping`.
 */
export function resolveWorldPostPlan(
  tier: QualityTierName,
  bloomEnabled?: boolean,
  hasSunProxy = true,
): WorldPostPlan {
  const post = worldConfig.post;
  const flags = post.tiers[tier];
  const effects: WorldPostEffectId[] = [];

  if (flags.ssao) {
    effects.push('ssao');
  }
  if (flags.godrays && hasSunProxy) {
    effects.push('godrays');
  }
  const shouldBloom = bloomEnabled !== undefined ? flags.bloom && bloomEnabled : flags.bloom;
  if (shouldBloom) {
    effects.push('bloom');
  }
  if (flags.smaa) {
    effects.push('smaa');
  }
  if (flags.vignette) {
    effects.push('vignette');
  }

  // ACES Filmic tone mapping is ALWAYS the final step, applied exactly once.
  effects.push('tonemapping');

  return {
    tier,
    rendererToneMapping: NoToneMapping,
    exposure: post.exposure,
    toneMappingMode: post.toneMappingMode,
    enableNormalPass: flags.ssao,
    effects,
    multisampling: post.multisampling,
    renderPriority: post.renderPriority,
  };
}

/**
 * Pure assertion helper validating that tone mapping is applied strictly once,
 * at the end of the pipeline, with renderer tone mapping disabled.
 */
export function countToneMappingSteps(plan: WorldPostPlan): number {
  const rendererCount = plan.rendererToneMapping === NoToneMapping ? 0 : 1;
  const postCount = plan.effects.filter((id) => id === 'tonemapping').length;
  return rendererCount + postCount;
}
