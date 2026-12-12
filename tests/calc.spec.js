import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { APP_URL, select, fmt } from './helpers.js';

// 計算の回帰テストはデータ駆動で行う。536通りは満貫切上げOFFの
// 基本計算が前提なので、初期値ON（#43）の影響を受けないよう、
// 各テストで保存値をOFFに固定してから開く。
// tests/groups.json に、あり得る536通りを層化ランダムで分けた
// グループA〜J（各54通り）が入っている。期待値も一緒に入っている。
// どのグループを回すかは環境変数 TEST_GROUP で選ぶ。
//   TEST_GROUP=A   … グループAの54通りだけ回す（ふだんはこれ）
//   TEST_GROUP=ALL … 536通り全部回す（初めての自動テストのときだけ）
// 決めていないときは A を回す。GitHub Actions では workflow の
// TEST_GROUP を見て、回すグループを切り替える。
const groups = JSON.parse(readFileSync(new URL('./groups.json', import.meta.url), 'utf8'));
const groupName = process.env.TEST_GROUP || 'A';
const cases =
  groupName === 'ALL'
    ? Object.entries(groups).flatMap(([g, list]) => list.map((c) => ({ ...c, group: g })))
    : (groups[groupName] || []).map((c) => ({ ...c, group: groupName }));
if (cases.length === 0) throw new Error(`TEST_GROUP が正しくありません: ${groupName}`);


test.describe(`計算（グループ${groupName}・${cases.length}通り）`, () => {
  for (const c of cases) {
    const who = `${c.dealer ? '親' : '子'}・${c.tsumo ? 'ツモ' : 'ロン'}・${c.fu}符・${c.han}翻`;
    test(`${who} = ${fmt(c.total)}点`, async ({ page }) => {
      await page.addInitScript(() => {
        try { localStorage.setItem('msc.kiriage', '0'); } catch (e) { /* noop */ }
      });
      await page.goto(APP_URL);
      await select(page, c);
      await expect(page.locator('#score-main')).toContainText(fmt(c.total));
      if (c.name) {
        await expect(page.locator('#hand-name')).toHaveText(c.name);
      } else {
        await expect(page.locator('#hand-name')).toBeEmpty();
      }
      if (c.tsumo) {
        // #25メモ2.4：ツモ支払い表記（#tsumo-detail）は廃止されたので、存在しないこと
        await expect(page.locator('#tsumo-detail')).toHaveCount(0);
      }
    });
  }
});
