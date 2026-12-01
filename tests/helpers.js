// テスト共通の部品（計算テスト・機能テストの両方から使う）

// テスト対象はリポジトリ直下の index.html。
// GitHub Actions でもローカルでも、同じファイルを開く。
export const APP_URL = `file://${process.cwd()}/index.html`;

// 親・子 / ロン・ツモ / 符 / 翻 を選ぶ共通の操作。
// 符と翻は data-fu / data-han 属性で指定する（座標では指定しない）。
export async function select(page, { dealer, tsumo, fu, han }) {
  await page.click(dealer ? '#btn-dealer' : '#btn-child');
  await page.click(tsumo ? '#btn-tsumo' : '#btn-ron');
  await page.locator(`#fu-chips button[data-fu="${fu}"]`).click();
  await page.locator(`#han-chips button[data-han="${han}"]`).click();
}

export const fmt = (n) => n.toLocaleString('en-US');
