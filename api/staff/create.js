import { getFirebaseAdmin, requireAdmin, sendError, textField, validateAssignment, writeDirectory } from '../../lib/firebaseAdmin.js';

export default async function handler(req, res) {
  let created;
  try {
    const actor = await requireAdmin(req);
    const { db } = getFirebaseAdmin();
    const name = textField(req.body?.name, 'Name');
    const email = textField(req.body?.email, 'Email', 254).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email.' });
    if (password.length < 8 || password.length > 128) return res.status(400).json({ error: 'Password must be 8 to 128 characters.' });

    created = await actor.auth.createUser({ email, password, displayName: name, disabled: false });
    const assignment = await validateAssignment(db, req.body || {}, created.uid);
    const profile = {
      name, email, ...assignment, active: true,
      createdAt: new Date().toISOString(), createdBy: actor.uid,
      createdByName: actor.profile.name || actor.profile.email || 'Administrator'
    };
    await db.doc(`users/${created.uid}`).create(profile);
    await writeDirectory(db, created.uid, profile);
    await actor.auth.setCustomUserClaims(created.uid, { role: assignment.role, active: true });
    return res.status(201).json({ uid: created.uid });
  } catch (error) {
    if (created) {
      const { auth, db } = getFirebaseAdmin();
      await Promise.allSettled([
        auth.deleteUser(created.uid),
        db.doc(`users/${created.uid}`).delete(),
        db.doc(`staffDirectory/${created.uid}`).delete()
      ]);
    }
    if (error?.code === 'auth/email-already-exists') return res.status(409).json({ error: 'That email already has an account.' });
    return sendError(res, error);
  }
}
