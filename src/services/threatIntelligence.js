// Fixed official feed: users cannot supply arbitrary fetch URLs.
let cache;
async function knownExploited() {
  if (cache && Date.now() - cache.loaded < 3600000) return cache.data;
  const response = await fetch('https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json', { signal: AbortSignal.timeout(15000) });
  if (!response.ok) { const e = new Error('Threat intelligence feed unavailable'); e.statusCode = 503; throw e; }
  const feed = await response.json();
  const data = {
    source: 'CISA Known Exploited Vulnerabilities', catalog_version: feed.catalogVersion,
    fetched_at: new Date().toISOString(),
    vulnerabilities: feed.vulnerabilities
      .filter(v => v.knownRansomwareCampaignUse === 'Known')
      .sort((left, right) => right.dateAdded.localeCompare(left.dateAdded))
      .slice(0, 100),
    limitation: 'Campaign association does not establish that your organization is vulnerable. Match against an authorized asset inventory.'
  };
  cache = { loaded: Date.now(), data };
  return data;
}
module.exports = { knownExploited };
