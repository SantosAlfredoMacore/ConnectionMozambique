const express = require('express');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, param, validationResult } = require('express-validator');

const db = require('../config/database');
const autenticarAdmin = require('../middleware/autenticarAdmin');

const router = express.Router();

const limitarLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({
    sucesso: false,
    mensagem: 'Demasiadas tentativas. Aguarde 15 minutos antes de tentar novamente.'
  })
});

function validar(req, res, next) {
  const erros = validationResult(req);

  if (!erros.isEmpty()) {
    return res.status(400).json({
      sucesso: false,
      mensagem: 'Dados inválidos.',
      erros: erros.array().map(e => ({
        campo: e.path,
        mensagem: e.msg
      }))
    });
  }

  next();
}

function apenasAdmin(req, res, next) {
  if (req.admin?.perfil !== 'admin') {
    return res.status(403).json({
      sucesso: false,
      mensagem: 'Esta operação exige perfil de administrador.'
    });
  }

  next();
}

async function registarActividade(
  req,
  accao,
  entidade,
  entidadeId,
  descricao
) {
  try {
    await db.execute(
      `INSERT INTO actividades
       (administrador_id, utilizador, accao, descricao,
        entidade, entidade_id, endereco_ip)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        req.admin?.id || null,
        req.admin?.nome || null,
        accao,
        descricao,
        entidade,
        entidadeId || null,
        req.ip
      ]
    );
  } catch (error) {
    console.error('Falha ao registar actividade:', error.message);
  }
}

/* LOGIN */
router.post(
  '/login',
  limitarLogin,
  [
    body('email').trim().isEmail(),
    body('senha').isString().notEmpty()
  ],
  validar,
  async (req, res, next) => {
    try {
      const email = req.body.email.trim().toLowerCase();

      const [rows] = await db.execute(
        `SELECT id, nome, email, senha_hash, perfil, ativo
         FROM administradores
         WHERE email = ?
         LIMIT 1`,
        [email]
      );

      if (!rows.length || Number(rows[0].ativo) !== 1) {
        return res.status(401).json({
          sucesso: false,
          mensagem: 'Email ou palavra-passe incorrectos.'
        });
      }

      const admin = rows[0];
      const passwordCorrecta = await bcrypt.compare(
        req.body.senha,
        admin.senha_hash
      );

      if (!passwordCorrecta) {
        return res.status(401).json({
          sucesso: false,
          mensagem: 'Email ou palavra-passe incorrectos.'
        });
      }

      if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
        throw new Error('JWT_SECRET deve ter pelo menos 32 caracteres.');
      }

      const token = jwt.sign(
        {
          sub: String(admin.id),
          tipo: 'admin'
        },
        process.env.JWT_SECRET,
        {
          expiresIn: process.env.JWT_EXPIRES_IN || '8h'
        }
      );

      await db.execute(
        'UPDATE administradores SET ultimo_login = NOW() WHERE id = ?',
        [admin.id]
      );

      await db.execute(
        `INSERT INTO actividades
         (administrador_id, utilizador, accao, descricao, endereco_ip)
         VALUES (?, ?, ?, ?, ?)`,
        [
          admin.id,
          admin.nome,
          'login',
          'Sessão administrativa iniciada.',
          req.ip
        ]
      );

      return res.json({
        sucesso: true,
        mensagem: 'Sessão iniciada com sucesso.',
        token,
        administrador: {
          id: admin.id,
          nome: admin.nome,
          email: admin.email,
          username: admin.email,
          perfil: admin.perfil,
          ativo: admin.ativo,
          activo: admin.ativo
        }
      });
    } catch (error) {
      next(error);
    }
  }
);

/* A partir daqui, as rotas exigem autenticação */
router.use(autenticarAdmin);

/* PERFIL DO ADMINISTRADOR AUTENTICADO */
router.get('/me', (req, res) => {
  res.json({
    sucesso: true,
    administrador: {
      ...req.admin,
      username: req.admin.email,
      activo: req.admin.ativo
    }
  });
});

/* ORÇAMENTOS */
router.get('/orcamentos', async (req, res, next) => {
  try {
    const [rows] = await db.execute(
      `SELECT id, nome, empresa, email, telefone, servico,
              urgencia, utilizadores, localizacao, desafios,
              consentimento, estado, origem, criado_em, actualizado_em
       FROM orcamentos
       ORDER BY criado_em DESC
       LIMIT 500`
    );

    res.json({
      sucesso: true,
      total: rows.length,
      dados: rows
    });
  } catch (error) {
    next(error);
  }
});

router.patch(
  '/orcamentos/:id',
  [
    param('id').isInt({ min: 1 }),
    body('estado').isIn([
      'novo', 'lido', 'em_analise',
      'respondido', 'concluido', 'cancelado'
    ])
  ],
  validar,
  async (req, res, next) => {
    try {
      const [resultado] = await db.execute(
        'UPDATE orcamentos SET estado = ? WHERE id = ?',
        [req.body.estado, req.params.id]
      );

      if (!resultado.affectedRows) {
        return res.status(404).json({
          sucesso: false,
          mensagem: 'Pedido de orçamento não encontrado.'
        });
      }

      await registarActividade(
        req,
        'actualizar_estado',
        'orcamento',
        req.params.id,
        `Estado alterado para ${req.body.estado}`
      );

      res.json({
        sucesso: true,
        mensagem: 'Estado do orçamento actualizado.'
      });
    } catch (error) {
      next(error);
    }
  }
);

/* MENSAGENS DE CONTACTO */
router.get('/contactos', async (req, res, next) => {
  try {
    const [rows] = await db.execute(
      `SELECT id, nome, email, mensagem, estado, origem,
              criado_em, actualizado_em
       FROM mensagens_contacto
       ORDER BY criado_em DESC
       LIMIT 500`
    );

    res.json({
      sucesso: true,
      total: rows.length,
      dados: rows
    });
  } catch (error) {
    next(error);
  }
});

router.patch(
  '/contactos/:id',
  [
    param('id').isInt({ min: 1 }),
    body('estado').isIn(['novo', 'lido', 'respondido', 'arquivado'])
  ],
  validar,
  async (req, res, next) => {
    try {
      const [resultado] = await db.execute(
        'UPDATE mensagens_contacto SET estado = ? WHERE id = ?',
        [req.body.estado, req.params.id]
      );

      if (!resultado.affectedRows) {
        return res.status(404).json({
          sucesso: false,
          mensagem: 'Mensagem de contacto não encontrada.'
        });
      }

      await registarActividade(
        req,
        'actualizar_estado',
        'contacto',
        req.params.id,
        `Estado alterado para ${req.body.estado}`
      );

      res.json({
        sucesso: true,
        mensagem: 'Estado da mensagem actualizado.'
      });
    } catch (error) {
      next(error);
    }
  }
);

/* NOTIFICAÇÕES */
router.get('/notificacoes', async (req, res, next) => {
  try {
    const [rows] = await db.execute(
      `SELECT id, tipo, referencia_id, titulo, mensagem, lida, criado_em
       FROM notificacoes
       ORDER BY criado_em DESC
       LIMIT 50`
    );

    const [[contagem]] = await db.execute(
      'SELECT COUNT(*) AS total FROM notificacoes WHERE lida = 0'
    );

    res.json({
      sucesso: true,
      nao_lidas: Number(contagem.total),
      dados: rows
    });
  } catch (error) {
    next(error);
  }
});

router.patch('/notificacoes/lidas/todas', async (req, res, next) => {
  try {
    await db.execute(
      'UPDATE notificacoes SET lida = 1 WHERE lida = 0'
    );

    res.json({ sucesso: true });
  } catch (error) {
    next(error);
  }
});

router.patch(
  '/notificacoes/:id/lida',
  [param('id').isInt({ min: 1 })],
  validar,
  async (req, res, next) => {
    try {
      const [resultado] = await db.execute(
        'UPDATE notificacoes SET lida = 1 WHERE id = ?',
        [req.params.id]
      );

      if (!resultado.affectedRows) {
        return res.status(404).json({
          sucesso: false,
          mensagem: 'Notificação não encontrada.'
        });
      }

      res.json({ sucesso: true });
    } catch (error) {
      next(error);
    }
  }
);

/* GESTÃO DE ADMINISTRADORES */
router.get('/utilizadores', apenasAdmin, async (req, res, next) => {
  try {
    const [rows] = await db.execute(
      `SELECT id, nome, email, perfil, ativo, ultimo_login, criado_em
       FROM administradores
       ORDER BY criado_em DESC`
    );

    const dados = rows.map(utilizador => ({
      ...utilizador,
      username: utilizador.email,
      activo: utilizador.ativo,
      ultimo_acesso: utilizador.ultimo_login
    }));

    res.json({
      sucesso: true,
      dados
    });
  } catch (error) {
    next(error);
  }
});

router.post(
  '/utilizadores',
  apenasAdmin,
  [
    body('nome').trim().notEmpty().isLength({ max: 150 }),
    body('email').trim().isEmail().isLength({ max: 190 }),
    body('senha').isLength({ min: 8 }),
    body('perfil').optional().isIn(['admin', 'editor'])
  ],
  validar,
  async (req, res, next) => {
    try {
      const nome = req.body.nome.trim();
      const email = req.body.email.trim().toLowerCase();
      const perfil = req.body.perfil || 'editor';
      const hash = await bcrypt.hash(req.body.senha, 12);

      const [resultado] = await db.execute(
        `INSERT INTO administradores
         (nome, email, senha_hash, perfil, ativo)
         VALUES (?, ?, ?, ?, 1)`,
        [nome, email, hash, perfil]
      );

      await registarActividade(
        req,
        'criar',
        'administrador',
        resultado.insertId,
        'Nova conta administrativa criada.'
      );

      res.status(201).json({
        sucesso: true,
        id: resultado.insertId,
        mensagem: 'Utilizador criado.'
      });
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  '/utilizadores/:id',
  apenasAdmin,
  [
    param('id').isInt({ min: 1 }),
    body('nome').optional().trim().notEmpty().isLength({ max: 150 }),
    body('email').optional().trim().isEmail().isLength({ max: 190 }),
    body('perfil').optional().isIn(['admin', 'editor']),
    body('ativo').optional().isBoolean(),
    body('activo').optional().isBoolean(),
    body('senha').optional().isLength({ min: 8 })
  ],
  validar,
  async (req, res, next) => {
    try {
      const campos = [];
      const valores = [];

      if (req.body.nome !== undefined) {
        campos.push('nome = ?');
        valores.push(req.body.nome.trim());
      }

      if (req.body.email !== undefined) {
        campos.push('email = ?');
        valores.push(req.body.email.trim().toLowerCase());
      }

      if (req.body.perfil !== undefined) {
        campos.push('perfil = ?');
        valores.push(req.body.perfil);
      }

      const estado = req.body.ativo ?? req.body.activo;

      if (estado !== undefined) {
        campos.push('ativo = ?');
        valores.push(estado ? 1 : 0);
      }

      if (req.body.senha) {
        campos.push('senha_hash = ?');
        valores.push(await bcrypt.hash(req.body.senha, 12));
      }

      if (!campos.length) {
        return res.status(400).json({
          sucesso: false,
          mensagem: 'Nenhum campo para actualizar.'
        });
      }

      valores.push(req.params.id);

      const [resultado] = await db.execute(
        `UPDATE administradores
         SET ${campos.join(', ')}
         WHERE id = ?`,
        valores
      );

      if (!resultado.affectedRows) {
        return res.status(404).json({
          sucesso: false,
          mensagem: 'Utilizador não encontrado.'
        });
      }

      await registarActividade(
        req,
        'actualizar',
        'administrador',
        req.params.id,
        'Dados da conta administrativa actualizados.'
      );

      res.json({
        sucesso: true,
        mensagem: 'Utilizador actualizado.'
      });
    } catch (error) {
      next(error);
    }
  }
);

/* DESACTIVAR CONTA SEM APAGAR REGISTOS */
router.delete(
  '/utilizadores/:id',
  apenasAdmin,
  [param('id').isInt({ min: 1 })],
  validar,
  async (req, res, next) => {
    try {
      if (String(req.params.id) === String(req.admin.id)) {
        return res.status(400).json({
          sucesso: false,
          mensagem: 'Não pode desactivar a sua própria conta.'
        });
      }

      const [resultado] = await db.execute(
        'UPDATE administradores SET ativo = 0 WHERE id = ?',
        [req.params.id]
      );

      if (!resultado.affectedRows) {
        return res.status(404).json({
          sucesso: false,
          mensagem: 'Utilizador não encontrado.'
        });
      }

      await registarActividade(
        req,
        'desactivar',
        'administrador',
        req.params.id,
        'Conta administrativa desactivada.'
      );

      res.json({
        sucesso: true,
        mensagem: 'Conta desactivada.'
      });
    } catch (error) {
      next(error);
    }
  }
);

/* ACTIVIDADES */
router.get('/actividades', async (req, res, next) => {
  try {
    const [rows] = await db.execute(
      `SELECT id, utilizador, accao, descricao, entidade,
              entidade_id, endereco_ip, criado_em
       FROM actividades
       ORDER BY criado_em DESC
       LIMIT 500`
    );

    res.json({
      sucesso: true,
      dados: rows
    });
  } catch (error) {
    next(error);
  }
});

/* VISITAS */
router.get('/visitas', async (req, res, next) => {
  try {
    const [rows] = await db.execute(
      `SELECT id, session_id, pagina, referencia, criado_em
       FROM visitas
       ORDER BY criado_em DESC
       LIMIT 1000`
    );

    res.json({
      sucesso: true,
      dados: rows
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
