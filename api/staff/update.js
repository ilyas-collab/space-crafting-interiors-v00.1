import { FieldValue } from 'firebase-admin/firestore';
import { apiError, getFirebaseAdmin, requireAdmin, sendError, textField, validateAssignment, writeDirectory } from '../../lib/firebaseAdmin.js';

export default async function handler(req, res) {
  try {
    const actor = await requireAdmin(req);
    const { db } = getFirebaseAdmin();
    const uid = textField(req.body?.uid, 'Account ID', 128);
    const name = textField(req.body?.name, 'Name');
    const active = req.body?.active;
    if (uid === actor.uid) throw apiError(400, 'Use a separate administrator account to change this account.');
    if (typeof active !== 'boolean') throw apiError(400, 'Account status is invalid.');

    const ref = db.doc(`users/${uid}`);
    const snapshot = await ref.get();
    if (!snapshot.exists) throw apiError(404, 'Staff account was not found.');
    const old = snapshot.data();
    const assignment = await validateAssignment(db, req.body || {}, uid);
    if (['admin', 'administrator', 'owner'].includes(String(old.role || '').toLowerCase()) && (assignment.role !== 'admin' || !active)) {
      const staff = await db.collection('users').get();
      const activeAdmins = staff.docs.filter(doc => doc.id !== uid && doc.data().active !== false && ['admin', 'administrator', 'owner'].includes(String(doc.data().role || '').toLowerCase()));
      if (activeAdmins.length === 0) throw apiError(400, 'The last active administrator cannot be removed or deactivated.');
    }

    const changes = {
      ...assignment,
      ...(assignment.role === 'manager' ? {} : { hierarchyVersion: FieldValue.delete() }),
      name, active, updatedAt: new Date().toISOString()
    };
    await db.runTransaction(async transaction => transaction.update(ref, changes));
    await writeDirectory(db, uid, { ...old, ...assignment, name, active });
    await actor.auth.updateUser(uid, { displayName: name, disabled: !active });
    await actor.auth.setCustomUserClaims(uid, { role: assignment.role, active });
    return res.status(200).json({ success: true });
  } catch (error) {
    return sendError(res, error);
  }
}
