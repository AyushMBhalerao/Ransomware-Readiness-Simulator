const db = require('../config/db');
// Organization owner is the tenant boundary. Admins do not bypass it.
function owned(kind, locate) {
  return async (req, res, next) => {
    try {
      const id = Number(locate(req));
      if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ success: false, message: 'Invalid resource ID' });
      const joins = {
        organization: 'organizations o',
        assessment: 'assessments a JOIN organizations o ON o.id=a.organization_id',
        recommendation: 'assessment_recommendations r JOIN assessments a ON a.id=r.assessment_id JOIN organizations o ON o.id=a.organization_id',
        run: 'tabletop_runs t JOIN assessments a ON a.id=t.assessment_id JOIN organizations o ON o.id=a.organization_id'
      };
      const aliases = { organization: 'o', assessment: 'a', recommendation: 'r', run: 't' };
      const rows = await db.query(`SELECT o.id FROM ${joins[kind]} WHERE ${aliases[kind]}.id=? AND o.created_by=?`, [id, req.user.id]);
      if (!rows.length) return res.status(404).json({ success: false, message: 'Resource not found' });
      next();
    } catch (e) { next(e); }
  };
}
module.exports = { owned };
