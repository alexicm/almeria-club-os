-- seed.sql — dados mínimos para dev/testes manuais (não usar em produção)
insert into houses(id, nome) values
  ('11111111-1111-1111-1111-111111111111','Casa Almeria Centro')
on conflict (id) do nothing;

insert into permissions(code, descricao) values
  ('transaction.create','Criar transação de consumo'),
  ('contract.adjust','Ajustar crédito'),
  ('contract.activate','Ativar contrato'),
  ('refund.create','Solicitar estorno')
on conflict (code) do nothing;
