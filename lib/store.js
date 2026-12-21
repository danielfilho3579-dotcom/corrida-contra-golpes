// Escolha do adaptador de dados:
// - Com SUPABASE_URL + SUPABASE_ANON_KEY + SUPABASE_SERVICE_ROLE_KEY
//   definidos (produção no Render): Supabase Auth + tabelas no Postgres.
// - Sem eles (desenvolvimento e testes): arquivo JSON local em data/.
// Nenhum segredo fica no código; tudo vem de variável de ambiente.

const useSupabase = Boolean(
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_ANON_KEY &&
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

module.exports = useSupabase
  ? require('./store-supabase')
  : require('./store-local');
