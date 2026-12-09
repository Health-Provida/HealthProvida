export const patientOrigin = import.meta.env.DEV
  ? `${window.location.protocol}//${window.location.hostname}:8080`
  : window.location.origin;
