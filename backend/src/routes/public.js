const express = require('express');
const rateLimit = require('express-rate-limit');
const { body, validationResult } = require('express-validator');
const db = require('../config/database');
const router = express.Router();
const publicLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { sucesso:false, mensagem:'Demasiados pedidos. Aguarde alguns minutos e tente novamente.' } });
function validar(req,res,next){ const errors=validationResult(req); if(!errors.isEmpty()) return res.status(400).json({sucesso:false,mensagem:'Verifique os campos do formulário.',erros:errors.array().map(e=>({campo:e.path,mensagem:e.msg}))}); next(); }
async function notificar(tipo,id,titulo,mensagem){
  try { await db.execute('INSERT INTO notificacoes (tipo, referencia_id, titulo, mensagem) VALUES (?,?,?,?)',[tipo,id,titulo,mensagem]); } catch(e) { if(e.code!=='ER_NO_SUCH_TABLE') throw e; }
}
router.post('/orcamentos', publicLimiter, [
  body('nome').trim().notEmpty().isLength({max:150}), body('empresa').trim().notEmpty().isLength({max:180}),
  body('email').trim().isEmail().isLength({max:180}), body('telefone').trim().notEmpty().isLength({max:40}),
  body('servico').trim().notEmpty().isLength({max:150}), body('urgencia').optional({values:'falsy'}).trim().isLength({max:40}),
  body('utilizadores').optional({values:'falsy'}).isInt({min:0}), body('localizacao').optional({values:'falsy'}).trim().isLength({max:255}),
  body('desafios').optional({values:'falsy'}).trim(), body('consentimento').custom(v=>[true,1,'1','on','true'].includes(v))
],validar,async(req,res,next)=>{
  try {
    const {nome,empresa,email,telefone,servico,urgencia,utilizadores,localizacao,desafios}=req.body;
    const origem=String(req.get('referer')||'').slice(0,500)||null;
    const [result]=await db.execute(`INSERT INTO orcamentos (nome,empresa,email,telefone,servico,urgencia,utilizadores,localizacao,desafios,consentimento,origem) VALUES (?,?,?,?,?,?,?,?,?,1,?)`,[nome,empresa,email.toLowerCase(),telefone,servico,urgencia||'media',utilizadores?Number(utilizadores):null,localizacao||null,desafios||null,origem]);
    await notificar('orcamento',result.insertId,'Novo pedido de orçamento',`${nome} enviou um pedido para ${servico}.`);
    return res.status(201).json({sucesso:true,mensagem:'Pedido de orçamento recebido com sucesso.',id:result.insertId});
  } catch(e){next(e);}
});
router.post('/contactos',publicLimiter,[body('nome').trim().notEmpty().isLength({max:150}),body('email').trim().isEmail().isLength({max:180}),body('mensagem').trim().notEmpty().isLength({max:10000})],validar,async(req,res,next)=>{
  try{
    const {nome,email,mensagem}=req.body; const origem=String(req.get('referer')||'').slice(0,500)||null;
    const [result]=await db.execute('INSERT INTO mensagens_contacto (nome,email,mensagem,origem) VALUES (?,?,?,?)',[nome,email.toLowerCase(),mensagem,origem]);
    await notificar('contacto',result.insertId,'Nova mensagem de contacto',`${nome} enviou uma mensagem.`);
    return res.status(201).json({sucesso:true,mensagem:'Mensagem recebida com sucesso.',id:result.insertId});
  }catch(e){next(e);}
});
router.post('/visitas',publicLimiter,[body('session_id').trim().notEmpty().isLength({max:120}),body('pagina').trim().notEmpty().isLength({max:500}),body('referencia').optional({values:'falsy'}).trim().isLength({max:500})],validar,async(req,res,next)=>{try{const {session_id,pagina,referencia}=req.body;await db.execute('INSERT INTO visitas (session_id,pagina,referencia,user_agent,endereco_ip) VALUES (?,?,?,?,?)',[session_id,pagina,referencia||null,String(req.get('user-agent')||'').slice(0,500),req.ip]);res.status(201).json({sucesso:true});}catch(e){next(e);}});
router.get('/servicos',async(req,res,next)=>{try{const [rows]=await db.execute('SELECT id,titulo,slug,descricao,imagem,ordem FROM servicos WHERE activo=1 ORDER BY ordem,id');res.json({sucesso:true,dados:rows});}catch(e){next(e);}});
router.get('/conteudos',async(req,res,next)=>{try{const [rows]=await db.execute('SELECT chave,titulo,conteudo,tipo FROM conteudos WHERE activo=1 ORDER BY chave');res.json({sucesso:true,dados:rows});}catch(e){next(e);}});
module.exports=router;
