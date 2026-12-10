import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';

initializeApp();
const db = getFirestore();
const auth = getAuth();
const REGION = 'us-central1';
const ROLE_VALUES = new Set(['admin', 'manager', 'team_leader', 'user']);

function cleanText(value, label, max = 120) {
  if (typeof value !== 'string') throw new HttpsError('invalid-argument', `${label} is required.`);
  const result = value.trim();
  if (!result || result.length > max) throw new HttpsError('invalid-argument', `${label} is invalid.`);
  return result;
}

function normalizeRole(role) {
  if (typeof role !== 'string' || !ROLE_VALUES.has(role)) {
    throw new HttpsError('invalid-argument', 'Choose a valid staff role.');
  }
  return role;
}

async function requireAdministrator(request) {
  if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'Sign in required.');
  const snapshot = await db.doc(`users/${request.auth.uid}`).get();
  const profile = snapshot.data();
  const role = String(profile?.role || '').toLowerCase();
  if (!snapshot.exists || profile?.active === false || !['admin', 'administrator', 'owner'].includes(role)) {
    throw new HttpsError('permission-denied', 'Administrator access required.');
  }
  return { uid: request.auth.uid, profile };
}

async function validateAssignment(input, uid) {
  const role = normalizeRole(input.role);
  const managerUid = role === 'admin' || role === 'manager' ? uid : cleanText(input.managerUid, 'Manager');
  const leaderUid = ['admin', 'manager', 'team_leader'].includes(role) ? uid : cleanText(input.leaderUid || managerUid, 'Team Leader');
  const commissionRate = Number(input.commissionRate ?? 0);
  if (!Number.isFinite(commissionRate) || commissionRate < 0 || commissionRate > 100) {
    throw new HttpsError('invalid-argument', 'Commission rate must be between 0 and 100.');
  }
  if (role === 'team_leader' || role === 'user') {
    const managerSnap = await db.doc(`staffDirectory/${managerUid}`).get();
    const manager = managerSnap.data();
    const managerRole = String(manager?.role || '').toLowerCase();
    const validManagerRole = ['admin', 'administrator', 'owner'].includes(managerRole)
      || (managerRole === 'manager' && Number(manager?.hierarchyVersion || 0) >= 2);
    if (!managerSnap.exists || manager?.active === false || !validManagerRole) {
      throw new HttpsError('invalid-argument', 'Select an active Administrator or Manager.');
    }
  }
  if (role === 'user') {
    const leaderSnap = await db.doc(`staffDirectory/${leaderUid}`).get();
    const leader = leaderSnap.data();
    const leaderRole = String(leader?.role || '').toLowerCase();
    if (!leaderSnap.exists || leader?.active === false || !['admin', 'administrator', 'owner', 'manager', 'team_leader', 'team leader'].includes(leaderRole)) {
      throw new HttpsError('invalid-argument', 'Select an active Administrator, Manager or Team Leader.');
    }
    if (leaderUid !== managerUid && leader.managerUid !== managerUid && leader.teamId !== managerUid) {
      throw new HttpsError('invalid-argument', 'The selected Team Leader must belong to the selected Manager.');
    }
  }
  return {
    role,
    managerUid,
    leaderUid,
    teamId: managerUid,
    ...(role === 'manager' ? { hierarchyVersion: 2 } : {}),
    commissionRate
  };
}

async function writeDirectory(uid, profile) {
  const record = {
    uid,
    name: profile.name,
    role: profile.role,
    managerUid: profile.managerUid || uid,
    leaderUid: profile.leaderUid || uid,
    teamId: profile.teamId || profile.managerUid || uid,
    hierarchyVersion: profile.hierarchyVersion === 2 ? 2 : 0,
    active: profile.active !== false,
    updatedAt: FieldValue.serverTimestamp()
  };
  await db.doc(`staffDirectory/${uid}`).set(record);
}

export const createStaffAccount = onCall({ region: REGION }, async request => {
  const actor = await requireAdministrator(request);
  const data = request.data || {};
  const name = cleanText(data.name, 'Name');
  const email = cleanText(data.email, 'Email', 254).toLowerCase();
  const password = typeof data.password === 'string' ? data.password : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpsError('invalid-argument', 'Enter a valid email.');
  if (password.length < 8 || password.length > 128) throw new HttpsError('invalid-argument', 'Password must be 8 to 128 characters.');

  let created;
  try {
    created = await auth.createUser({ email, password, displayName: name, disabled: false });
    const assignment = await validateAssignment(data, created.uid);
    const profile = {
      name, email, ...assignment, active: true,
      createdAt: new Date().toISOString(), createdBy: actor.uid,
      createdByName: actor.profile.name || actor.profile.email || 'Administrator'
    };
    await db.doc(`users/${created.uid}`).create(profile);
    await writeDirectory(created.uid, profile);
    await auth.setCustomUserClaims(created.uid, { role: assignment.role, active: true });
    return { uid: created.uid };
  } catch (error) {
    if (created) {
      await Promise.allSettled([
        auth.deleteUser(created.uid),
        db.doc(`users/${created.uid}`).delete(),
        db.doc(`staffDirectory/${created.uid}`).delete()
      ]);
    }
    if (error instanceof HttpsError) throw error;
    if (error?.code === 'auth/email-already-exists') throw new HttpsError('already-exists', 'That email already has an account.');
    console.error('createStaffAccount failed', error);
    throw new HttpsError('internal', 'Could not create staff account.');
  }
});

export const updateStaffAccount = onCall({ region: REGION }, async request => {
  await requireAdministrator(request);
  const data = request.data || {};
  const uid = cleanText(data.uid, 'Account ID', 128);
  const name = cleanText(data.name, 'Name');
  const active = data.active;
  if (uid === request.auth.uid) throw new HttpsError('failed-precondition', 'Use a separate administrator account to change this account.');
  if (typeof active !== 'boolean') throw new HttpsError('invalid-argument', 'Account status is invalid.');
  const oldSnapshot = await db.doc(`users/${uid}`).get();
  if (!oldSnapshot.exists) throw new HttpsError('not-found', 'Staff account was not found.');
  const old = oldSnapshot.data();
  const assignment = await validateAssignment(data, uid);
  const role = assignment.role;
  if (['admin', 'administrator', 'owner'].includes(String(old.role || '').toLowerCase()) && (role !== 'admin' || !active)) {
    const admins = await db.collection('users').where('role', 'in', ['admin', 'administrator', 'owner']).get();
    if (admins.docs.filter(item => item.id !== uid && item.data().active !== false).length === 0) {
      throw new HttpsError('failed-precondition', 'The last active administrator cannot be removed or deactivated.');
    }
  }
  const profile = { ...assignment, ...(role === 'manager' ? {} : { hierarchyVersion: FieldValue.delete() }), name, active, updatedAt: new Date().toISOString() };
  try {
    await auth.updateUser(uid, { displayName: name, disabled: !active });
    await db.doc(`users/${uid}`).update(profile);
    await writeDirectory(uid, { ...old, ...profile });
    await auth.setCustomUserClaims(uid, { role, active });
    return { success: true };
  } catch (error) {
    console.error('updateStaffAccount failed', error);
    if (error instanceof HttpsError) throw error;
    throw new HttpsError('internal', 'Could not update staff account.');
  }
});

export const removeStaffAccount = onCall({ region: REGION }, async request => {
  await requireAdministrator(request);
  const uid = cleanText(request.data?.uid, 'Account ID', 128);
  if (uid === request.auth.uid) throw new HttpsError('failed-precondition', 'You cannot remove your own account.');
  const ref = db.doc(`users/${uid}`);
  const snapshot = await ref.get();
  if (!snapshot.exists) throw new HttpsError('not-found', 'Staff account was not found.');
  const old = snapshot.data();
  if (['admin', 'administrator', 'owner'].includes(String(old.role || '').toLowerCase())) {
    const admins = await db.collection('users').where('role', 'in', ['admin', 'administrator', 'owner']).get();
    if (admins.docs.filter(item => item.id !== uid && item.data().active !== false).length === 0) {
      throw new HttpsError('failed-precondition', 'The last active administrator cannot be removed.');
    }
  }
  try {
    await auth.deleteUser(uid);
    await Promise.all([ref.delete(), db.doc(`staffDirectory/${uid}`).delete()]);
    return { success: true };
  } catch (error) {
    console.error('removeStaffAccount failed', error);
    throw new HttpsError('internal', 'Could not remove staff account.');
  }
});
