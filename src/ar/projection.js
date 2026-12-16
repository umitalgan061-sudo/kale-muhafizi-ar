import { Matrix4, Vector3 } from 'three';

// Compute a full 3D projective camera, with the measured table as its XZ plane.
// The four taps specify a homography, not the phone's lens intrinsics. Estimate
// focal length and the vertical axis while keeping all points on the plane exact.
export function tableProjection(points, width, height) {
  return tablePose(points, width, height)?.projection ?? null;
}

// Keep the measured table homography for interactions. Correct the 3D models
// separately so a skewed or non-3:2 physical surface cannot shear the towers.
export function tablePose([a, b, c, d], width, height) {
  const dx = b.x - c.x,
    dy = b.y - c.y,
    ex = d.x - c.x,
    ey = d.y - c.y;
  const det = dx * ey - dy * ex;
  if (Math.abs(det) < 1e-7) return null;
  const sx = a.x - b.x + c.x - d.x,
    sy = a.y - b.y + c.y - d.y;
  const g = (sx * ey - sy * ex) / det,
    h = (dx * sy - dy * sx) / det;
  const focal = 0.92 * Math.max(width, height);
  // Right, down, forward camera coordinates. Table spans [-.75,.75] × [-.5,.5].
  const ray = ({ x, y }) => new Vector3(((x - 0.5) * width) / focal, ((y - 0.5) * height) / focal, 1);
  const origin = ray(a);
  const x = ray(b)
    .multiplyScalar(1 + g)
    .sub(origin)
    .divideScalar(1.5);
  const z = ray(d)
    .multiplyScalar(1 + h)
    .sub(origin);
  const cross = z.clone().cross(x);
  const area = cross.length();
  if (!Number.isFinite(area) || area < 1e-8 || area < 0.1 * x.length() * z.length()) return null;
  const normal = cross.normalize();
  // The orthogonal frame bisects the discrepancy in the two measured axes.
  const right = x.clone().normalize().add(normal.clone().cross(z).normalize()).normalize();
  const forward = right.clone().cross(normal).normalize();
  const scale = Math.sqrt(area);
  const y = normal.clone().multiplyScalar(scale);
  const rigid = new Matrix4().makeBasis(right, normal, forward).scale(new Vector3(scale, scale, scale));
  const correction = new Matrix4().makeBasis(x, y, z).invert().multiply(rigid);
  const t = origin.clone().addScaledVector(x, 0.75).addScaledVector(z, 0.5);
  if (!Number.isFinite(t.z) || Math.min(1 + g, 1 + h, 1 + g + h) < 0.05 || y.dot(t) >= 0) return null;
  const axes = new Matrix4().makeBasis(x, y, z).setPosition(t);
  const view = new Matrix4().set(
    (2 * focal) / width,
    0,
    0,
    0,
    0,
    (-2 * focal) / height,
    0,
    0,
    0,
    0,
    4.02 / 3.98,
    (-0.16 / 3.98) * t.z,
    0,
    0,
    1,
    0,
  );
  return { projection: view.multiply(axes), normal, correction, axes };
}

// Suppress subpixel hand tremor while responding immediately to a deliberate
// camera move. Never interpolate across tracking loss or a viewport change.
export function stabilize(old, points, width, height) {
  if (!old || old.length !== 4) return points;
  const motion = Math.max(
    ...points.map((p, i) => Math.hypot((p.x - old[i].x) * width, (p.y - old[i].y) * height)),
  );
  if (motion >= 12) return points;
  const alpha = 0.18 + 0.82 * (motion / 12) ** 1.4;
  return points.map((p, i) => ({
    x: old[i].x + alpha * (p.x - old[i].x),
    y: old[i].y + alpha * (p.y - old[i].y),
  }));
}
