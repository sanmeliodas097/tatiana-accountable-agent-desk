'use strict';
/**
 * Deterministic keyword triage — no model, no network, same input always
 * gives the same verdict. This is the paid service sold over x402.
 *
 * Verdict priority: duplicate > valid > needs-more-evidence.
 */
const DUPLICATE_SIGNALS = [
  'duplicate', 'dupe', 'already reported', 'same as', 'known issue',
  'already known', 'reported before', 'existing report', 'same bug',
];
const VALID_SIGNALS = [
  'reentrancy', 're-entrancy', 'overflow', 'underflow', 'access control',
  'unauthorized', 'injection', 'sql injection', 'xss', 'cross-site scripting',
  'bypass', 'privilege escalation', 'reproduce', 'proof of concept', 'poc',
  'steps to reproduce', 'impact', 'vulnerability', 'exploit', 'front-running',
  'frontrun', 'oracle manipulation', 'denial of service', 'dos', 'flash loan',
  'integer overflow', 'unchecked', 'delegatecall', 'selfdestruct',
];

function triage(report) {
  const text = String(report || '');
  const lower = text.toLowerCase();
  const reasons = [];

  const dupHits = DUPLICATE_SIGNALS.filter((w) => lower.includes(w));
  if (dupHits.length > 0) {
    reasons.push(`mentions duplicate signals: ${dupHits.join(', ')}`);
    return { verdict: 'duplicate', reasons };
  }

  const validHits = VALID_SIGNALS.filter((w) => lower.includes(w));
  const hasRepro = lower.includes('reproduc') || lower.includes('steps to');
  const hasImpact = lower.includes('impact') || lower.includes('loss') || lower.includes('funds');
  const hasLocation = lower.includes('contract') || lower.includes('function') || lower.includes('line') || lower.includes('file');

  if (validHits.length >= 2 && hasRepro) {
    reasons.push(`matches vulnerability signals: ${validHits.join(', ')}`);
    reasons.push('includes reproduction steps');
    if (hasImpact) reasons.push('states impact');
    if (hasLocation) reasons.push('points at a location (contract/function)');
    return { verdict: 'valid', reasons };
  }
  if (validHits.length >= 1 && hasRepro && (hasImpact || hasLocation)) {
    reasons.push(`matches vulnerability signal: ${validHits.join(', ')}`);
    reasons.push('includes reproduction steps and context');
    return { verdict: 'valid', reasons };
  }

  // needs-more-evidence — say exactly what is missing.
  if (text.trim().length < 40) reasons.push('report too short (< 40 chars) to judge');
  if (validHits.length === 0) reasons.push('no recognizable vulnerability signal (no bug class, no impact keyword)');
  if (!hasRepro) reasons.push('no reproduction steps');
  if (!hasImpact) reasons.push('no impact stated');
  if (!hasLocation) reasons.push('no contract/function/location given');
  if (validHits.length === 1) reasons.push(`only one weak signal: ${validHits.join(', ')} — add repro + impact`);
  return { verdict: 'needs-more-evidence', reasons };
}

module.exports = { triage };
