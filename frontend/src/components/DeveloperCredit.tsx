import attribution from '../../../config/attribution.json';

export function DeveloperCredit() {
  return <div className="developer-credit" aria-label="Software developer">
    Developed by <strong>{attribution.developer}</strong><span aria-hidden="true"> · </span>
    <a href={attribution.website}>{attribution.company}</a>
  </div>;
}
