require('dotenv').config();

const bcrypt = require('bcryptjs');
const db = require('../src/config/database');

(async () => {
  try {
    const [administradores] = await db.execute(
      'SELECT id FROM administradores LIMIT 1'
    );

    if (administradores.length > 0) {
      console.log(
        'Já existe pelo menos um administrador. Nenhuma conta foi criada.'
      );
      return;
    }

    const nome = (process.env.ADMIN_NOME || '').trim();
    const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const senha = process.env.ADMIN_PASSWORD || '';

    if (!nome || !email || !senha || senha.length < 12) {
      throw new Error(
        'Defina ADMIN_NOME, ADMIN_EMAIL e ADMIN_PASSWORD ' +
        '(mínimo de 12 caracteres) no .env.'
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('ADMIN_EMAIL não contém um endereço válido.');
    }

    const hash = await bcrypt.hash(senha, 12);

    const [resultado] = await db.execute(
      `INSERT INTO administradores
       (nome, email, senha_hash, perfil, ativo)
       VALUES (?, ?, ?, 'admin', 1)`,
      [nome, email, hash]
    );

    console.log(
      `Administrador inicial criado com sucesso. ID: ${resultado.insertId}`
    );
    console.log(
      'Por segurança, remova as variáveis ADMIN_* do .env após a operação.'
    );
  } catch (error) {
    console.error('Erro ao criar administrador:', error.message);
    process.exitCode = 1;
  } finally {
    await db.end();
  }
})();