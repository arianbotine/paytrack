import { test } from '../../fixtures/full-stack.ts';
import { MasterDataPage } from '../../pages/index.ts';

test.describe('Cadastros Base (Full-Stack)', () => {
  test('cria e lista fornecedor, cliente e categoria via UI', async ({
    page,
  }) => {
    const suffix = Date.now();
    const masterData = new MasterDataPage(page);

    await masterData.gotoVendors();
    await masterData.createSimpleEntity(
      /Novo Credor|Novo Fornecedor|Adicionar/i,
      `Fornecedor UI ${suffix}`
    );

    await masterData.gotoCustomers();
    await masterData.createSimpleEntity(
      /Novo Devedor|Novo Cliente|Adicionar/i,
      `Cliente UI ${suffix}`
    );

    await masterData.gotoCategories();
    await masterData.createSimpleEntity(
      /Nova Categoria|Adicionar/i,
      `Categoria UI ${suffix}`
    );
  });
});
