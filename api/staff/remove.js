import { apiError, getFirebaseAdmin, requireAdmin, sendError, textField } from '../../lib/firebaseAdmin.js';

export default async function handler(req, res) {
  try {
    const actor = await requireAdmin(req);
    const { db } = getFirebaseAdmin();
    const uid = textField(req.body?.uid, 'Account ID', 128);
    if (uid === actor.uid) throw apiError(400, 'You cannot remove your own account.');
    const ref = db.doc(`users/${uid}`);
    const snapshot = await ref.get();
    if (!snapshot.exists) throw apiError(404, 'Staff account was not found.');
    const old = snapshot.data();
    if (['admin', 'administrator', 'owner'].includes(String(old.role || '').toLowerCase())) {
      const staff = await db.collection('users').get();
      const activeAdmins = staff.docs.filter(doc => doc.id !== uid && doc.data().active !== false && ['admin', 'administrator', 'owner'].includes(String(doc.data().role || '').toLowerCase()));
      if (activeAdmins.length === 0) throw apiError(400, 'The last active administrator cannot be removed.');
    }
    await actor.auth.deleteUser(uid);
    await Promise.all([ref.delete(), db.doc(`staffDirectory/${uid}`).delete()]);
    return res.status(200).json({ success: true });
  } catch (error) {
    return sendError(res, error);
  }
}
