const jwt = require('jsonwebtoken');
const db = require('../config/database');

async function autenticarAdmin(req, res, next) {
  try {
    const [scheme, token] = String(req.headers.authorization || '').split(' ');

    if (scheme !== 'Bearer' || !token) {
      return res.status(401).json({
        sucesso: false,
        mensagem: 'Autenticação necessária.'
      });
    }

    if (!process.env.JWT_SECRET) {
      throw new Error('JWT_SECRET não está configurado.');
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (decoded.tipo !== 'admin' || !decoded.sub) {
      return res.status(401).json({
        sucesso: false,
        mensagem: 'Token sem autorização administrativa.'
      });
    }

    const [rows] = await db.execute(
      `SELECT id, nome, email, perfil, ativo
       FROM administradores
       WHERE id = ?
       LIMIT 1`,
      [decoded.sub]
    );

    if (!rows.length || Number(rows[0].ativo) !== 1) {
      return res.status(401).json({
        sucesso: false,
        mensagem: 'Conta administrativa inválida ou inactiva.'
      });
    }

    req.admin = rows[0];
    res.setHeader('Cache-Control', 'no-store');

    return next();
  } catch (error) {
    if (
      ['JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError']
        .includes(error.name)
    ) {
      return res.status(401).json({
        sucesso: false,
        mensagem: 'Sessão inválida ou expirada. Inicie sessão novamente.'
      });
    }

    return next(error);
  }
}

module.exports = autenticarAdmin;
