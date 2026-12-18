const devPorts = { provider: 5175, admin: 5177, lab: 5174, 'imaging-center': 5176 };

export function portalUrl(portal: keyof typeof devPorts) {
  const origin = import.meta.env.DEV
    ? `${window.location.protocol}//${window.location.hostname}:${devPorts[portal]}`
    : window.location.origin;
  return `${origin}/${portal}`;
}
