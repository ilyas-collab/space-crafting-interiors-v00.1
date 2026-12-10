import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

let cached;

export function getFirebaseAdmin() {
  if (cached) return cached;
  const rawCredentials = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!rawCredentials) throw new Error('Missing FIREBASE_SERVICE_ACCOUNT environment variable.');

  let serviceAccount;
  try {
    serviceAccount = JSON.parse(rawCredentials);
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT must contain the full service-account JSON.');
  }

  const app = getApps()[0] || initializeApp({
    credential: cert(serviceAccount),
    projectId: serviceAccount.project_id || 'comfort-furniture-4a5cc'
  });
  cached = { auth: getAuth(app), db: getFirestore(app) };
  return cached;
}

export function sendError(res, error) {
  const known = error?.statusCode && error?.publicMessage;
  if (known) return res.status(error.statusCode).json({ error: error.publicMessage });
  console.error('Staff API failed:', error);
  return res.status(500).json({ error: 'Server could not complete the request.' });
}

export function apiError(statusCode, publicMessage) {
  return Object.assign(new Error(publicMessage), { statusCode, publicMessage });
}

export async function requireAdmin(req) {
  if (req.method !== 'POST') throw apiError(405, 'Method not allowed.');
  const authorization = String(req.headers.authorization || '');
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) throw apiError(401, 'Please sign in again.');

  const { auth, db } = getFirebaseAdmin();
  let decoded;
  try {
    decoded = await auth.verifyIdToken(match[1], true);
  } catch {
    throw apiError(401, 'Your sign-in has expired. Please sign in again.');
  }

  const profileSnapshot = await db.doc(`users/${decoded.uid}`).get();
  const profile = profileSnapshot.data();
  const role = String(profile?.role || '').toLowerCase();
  if (!profileSnapshot.exists || profile?.active === false || !['admin', 'administrator', 'owner'].includes(role)) {
    throw apiError(403, 'Administrator access required.');
  }
  return { uid: decoded.uid, profile, auth, db };
}

export function textField(value, label, max = 120) {
  if (typeof value !== 'string') throw apiError(400, `${label} is required.`);
  const result = value.trim();
  if (!result || result.length > max) throw apiError(400, `${label} is invalid.`);
  return result;
}

export function normalizeRole(role) {
  if (!['admin', 'manager', 'team_leader', 'user'].includes(role)) {
    throw apiError(400, 'Choose a valid staff role.');
  }
  return role;
}

export async function validateAssignment(db, input, uid) {
  const role = normalizeRole(input.role);
  const managerUid = role === 'admin' || role === 'manager' ? uid : textField(input.managerUid, 'Manager', 128);
  const leaderUid = ['admin', 'manager', 'team_leader'].includes(role) ? uid : textField(input.leaderUid || managerUid, 'Team Leader', 128);
  const commissionRate = Number(input.commissionRate ?? 0);
  if (!Number.isFinite(commissionRate) || commissionRate < 0 || commissionRate > 100) {
    throw apiError(400, 'Commission rate must be between 0 and 100.');
  }

  const getStaff = async staffUid => {
    const directory = await db.doc(`staffDirectory/${staffUid}`).get();
    if (directory.exists) return directory.data();
    const user = await db.doc(`users/${staffUid}`).get();
    return user.exists ? user.data() : null;
  };

  if (role === 'team_leader' || role === 'user') {
    const manager = await getStaff(managerUid);
    const managerRole = String(manager?.role || '').toLowerCase();
    const isAdminRole = ['admin', 'administrator', 'owner'].includes(managerRole);
    const isManagerRole = managerRole === 'manager' && Number(manager?.hierarchyVersion || 0) >= 2;
    if (!manager || manager.active === false || (!isAdminRole && !isManagerRole)) {
      throw apiError(400, 'Select an active Administrator or Manager.');
    }
  }

  if (role === 'user') {
    const leader = await getStaff(leaderUid);
    const leaderRole = String(leader?.role || '').toLowerCase();
    if (!leader || leader.active === false || !['admin', 'administrator', 'owner', 'manager', 'team_leader', 'team leader'].includes(leaderRole)) {
      throw apiError(400, 'Select an active Administrator, Manager or Team Leader.');
    }
    if (leaderUid !== managerUid && leader.managerUid !== managerUid && leader.teamId !== managerUid) {
      throw apiError(400, 'The selected Team Leader must belong to the selected Manager.');
    }
  }

  return {
    role, managerUid, leaderUid, teamId: managerUid,
    ...(role === 'manager' ? { hierarchyVersion: 2 } : {}),
    commissionRate
  };
}

export async function writeDirectory(db, uid, profile) {
  await db.doc(`staffDirectory/${uid}`).set({
    uid,
    name: profile.name,
    role: profile.role,
    managerUid: profile.managerUid || uid,
    leaderUid: profile.leaderUid || uid,
    teamId: profile.teamId || profile.managerUid || uid,
    hierarchyVersion: profile.hierarchyVersion === 2 ? 2 : 0,
    active: profile.active !== false,
    updatedAt: new Date().toISOString()
  });
}
