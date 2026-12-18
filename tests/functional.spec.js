import { test, expect } from '@playwright/test';
import { APP_URL, select, fmt } from './helpers.js';
import fs from 'fs';

// 機能テスト（ロジック制御・表示・レイアウトの確認）。
// 点数計算の536通りは tests/calc.spec.js に分けてある。
// CI では計算テストと機能テストを別ジョブで回し、どちらで
// 失敗したかを切り分けられるようにしている。
test.describe('ロジック制御', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(APP_URL);
  });

  test('20符を選ぶと1翻は選べなくなり、1翻のままなら2翻に動く', async ({ page }) => {
    // #6の順番制御では符を先に選ぶので、30符・1翻を選んでから符を20符に変える経路で確かめる（案A）
    await select(page, { dealer: false, tsumo: true, fu: 30, han: 1 });
    await page.locator('#fu-chips button[data-fu="20"]').click();
    // 1翻ボタンが無効になり、2翻が選ばれた状態になる
    await expect(page.locator('#han-chips button[data-han="1"]')).toBeDisabled();
    await expect(page.locator('#han-chips button[data-han="2"]')).toHaveAttribute('aria-pressed', 'true');
  });

  test('25符を選ぶと1翻は選べなくなる', async ({ page }) => {
    await page.click('#btn-child');
    await page.click('#btn-tsumo');
    await page.locator('#fu-chips button[data-fu="25"]').click();
    await expect(page.locator('#han-chips button[data-han="1"]')).toBeDisabled();
  });

  test('110符を選ぶと1翻は選べなくなり、1翻のままなら2翻に動く', async ({ page }) => {
    // #40：110符は届く構成が必ず2つ目の役を伴うため、1翻では成立しない。
    // 20符・25符と同じ形で、30符・1翻を選んでから符を110符に変える経路で確かめる（案A）
    await select(page, { dealer: false, tsumo: true, fu: 30, han: 1 });
    await page.locator('#fu-chips button[data-fu="110"]').click();
    // 1翻ボタンが無効になり、2翻が選ばれた状態になる
    await expect(page.locator('#han-chips button[data-han="1"]')).toBeDisabled();
    await expect(page.locator('#han-chips button[data-han="2"]')).toHaveAttribute('aria-pressed', 'true');
  });

  test('110符・2翻は選べて計算できる（制御の対象は1翻だけ）', async ({ page }) => {
    // #40：110符×2翻は三暗刻のみで成立するので、制御で巻き込まない
    await select(page, { dealer: false, tsumo: false, fu: 110, han: 2 });
    await expect(page.locator('#score-main')).toContainText('7,100');
  });

  test('ロンのとき20符は選べない', async ({ page }) => {
    await page.click('#btn-child');
    await page.click('#btn-ron');
    await expect(page.locator('#fu-chips button[data-fu="20"]')).toBeDisabled();
  });

  test('ツモで20符を選んでロンに切り替えると30符に動く', async ({ page }) => {
    await select(page, { dealer: false, tsumo: true, fu: 20, han: 2 });
    await page.click('#btn-ron');
    await expect(page.locator('#fu-chips button[data-fu="30"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#fu-chips button[data-fu="20"]')).toBeDisabled();
  });

  test('5翻以上でも符は選べるが、点数は満貫で変わらない', async ({ page }) => {
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 5 });
    await expect(page.locator('#score-main')).toContainText('8,000');
    await expect(page.locator('#fu-chips button[data-fu="110"]')).toBeEnabled();
    await page.locator('#fu-chips button[data-fu="110"]').click();
    await expect(page.locator('#score-main')).toContainText('8,000');
  });
});

test.describe('表示とリセット', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(APP_URL);
  });

  test('初期状態はディスプレイが「―」（入力Clearを押した状態と同じ）', async ({ page }) => {
    await expect(page.locator('#score-main')).toHaveText('―');
    // #29・2.8で、初期状態の内訳はプレースホルダの骨格を表示する
    // ようになった（旧 #bd-base は #27・2.6 で廃止済み）。
    // 未選択の符・翻は「符」「翻」と表示する（#29・2.10）
    await expect(page.locator('#display-breakdown')).toBeVisible();
    await expect(page.locator('#bd-common')).toContainText('基本点: 符 × 2(翻+2) = ―');
    await expect(page.locator('#panel-table4 .guide-cross')).toHaveCount(0);
  });

  test('入力Clearを押すと結果とハイライトが消える', async ({ page }) => {
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 3 });
    await expect(page.locator('#score-main')).toContainText('3,900');
    await page.click('#btn-clear');
    await expect(page.locator('#score-main')).toHaveText('―');
    await expect(page.locator('#panel-table4 .guide-cross')).toHaveCount(0);
  });

  test('入力に合わせて早見表に金のガイド線が出る', async ({ page }) => {
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 3 });
    // 広い画面用の表と狭い画面用の表の両方にガイド線が出る（片方は非表示）
    await expect(page.locator('#panel-table4 .score-wide .guide-cross')).toHaveCount(1);
    await expect(page.locator('#panel-table4 td.is-highlight')).not.toHaveCount(0);
  });

  test('満貫以上のとき右下に役名が出る', async ({ page }) => {
    await select(page, { dealer: false, tsumo: false, fu: 40, han: 4 });
    await expect(page.locator('#hand-name')).toHaveText('満貫');
  });

  test('役名の有無で点数の表示高さが変わらず、①②③の底がそろう（#43 QA）', async ({ page }) => {
    // ①符・翻／②役名／③得点は文字の底（ベースライン）でそろえる。
    // ②の明朝体は字形の下端がベースラインより下へ出るため、
    // 0.08em上げて見た目の底を合わせる（モックE2で確定）。
    // ②の有無で③まで上下しないよう、見えない基準文字を常駐させる。
    // 行全体は4px下げ、③のカンマは残す。
    const measure = () => page.evaluate(() => {
      const rect = (selector) => {
        const r = document.querySelector(selector).getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, center: (r.top + r.bottom) / 2 };
      };
      const row = document.querySelector('.result-bottom');
      return {
        alignItems: getComputedStyle(row).alignItems,
        rowTop: getComputedStyle(row).top,
        beforeContent: getComputedStyle(row, '::before').content,
        afterContent: getComputedStyle(row, '::after').content,
        handText: document.querySelector('#hand-name').textContent,
        scoreText: document.querySelector('#score-main').textContent,
        handFontSize: parseFloat(getComputedStyle(document.querySelector('#hand-name')).fontSize),
        handTransform: getComputedStyle(document.querySelector('#hand-name')).transform,
        row: rect('.result-bottom'),
        fuHan: rect('#fu-han'),
        hand: rect('#hand-name'),
        score: rect('#score-main'),
        unit: rect('#score-main .unit'),
      };
    });

    for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(viewport);
      await page.reload();
      await page.evaluate(() => document.fonts.ready);
      await select(page, { dealer: false, tsumo: false, fu: 30, han: 3 });
      const noName = await measure();
      await page.locator('#han-chips button[data-han="4"]').click();
      const mangan = await measure();
      await page.locator('#han-chips button[data-han="6"]').click();
      const haneman = await measure();

      expect(noName.handText).toBe('');
      expect(mangan.handText).toBe('満貫');
      expect(haneman.handText).toBe('跳満');
      expect(mangan.scoreText).toBe('8,000点');
      for (const state of [noName, mangan, haneman]) {
        expect(state.alignItems).toBe('baseline');
        expect(state.rowTop).toBe('4px');
        expect(state.beforeContent).toContain('満');
        expect(state.afterContent).toContain('8');
        expect(Math.abs(state.score.top - noName.score.top)).toBeLessThan(0.01);
        expect(Math.abs(state.score.bottom - noName.score.bottom)).toBeLessThan(0.01);
        // ①と③の箱の下端は、ベースライン揃えでほぼ一致する
        expect(Math.abs(state.fuHan.bottom - state.score.bottom)).toBeLessThan(4);
      }
      for (const state of [mangan, haneman]) {
        // ②は0.08em上げて、①③と見た目の底を合わせる
        const handTy = Number(state.handTransform.match(/matrix\([^,]+,[^,]+,[^,]+,[^,]+,[^,]+,\s*([-\d.]+)\)/)[1]);
        expect(Math.abs(handTy + state.handFontSize * 0.08)).toBeLessThan(0.1);
        // 箱の下端は代替フォントで数px変わるため、緩い上限だけ守る
        expect(Math.abs(state.hand.bottom - state.score.bottom)).toBeLessThan(9);
      }
    }
  });
});

test.describe('満貫切上げスイッチ（#43の仕様）', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(APP_URL);
  });

  async function readKiriageCells(page) {
    return page.evaluate(() => {
      const fuRows = { 30: 2, 60: 5 };
      const combos = [[30, 4], [60, 3]];
      const cells = [];
      const push = (cell) => cells.push({
        ron: cell.querySelector('.ron').textContent,
        tsumo: cell.querySelector('.tsumo').textContent,
      });
      const wide = document.querySelector('#panel-table4 .score-wide .full-table');
      for (const [fu, han] of combos) {
        const row = wide.tBodies[0].rows[fuRows[fu]];
        push(row.children[4 - han]); // 親
        push(row.children[4 + han]); // 子
      }
      const splits = document.querySelectorAll('#panel-table4 .score-split .full-table');
      for (const table of splits) {
        for (const [fu, han] of combos) {
          push(table.tBodies[0].rows[fuRows[fu]].children[han]);
        }
      }
      return cells;
    });
  }

  test('初期値はONで、子・30符4翻は最初から8,000点の満貫になる', async ({ page }) => {
    await expect(page.locator('#btn-mangan')).toBeEnabled();
    await expect(page.locator('#btn-mangan')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#mangan-btn-text')).toHaveText('ON');
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 4 });
    await expect(page.locator('#score-main')).toContainText('8,000');
    // #1のQAで見つかった「子の役名が出ない」不具合の再発防止
    await expect(page.locator('#hand-name')).toHaveText('満貫');
  });

  test('入力前・対象外でも切り替えられ、対象に戻ると効く', async ({ page }) => {
    // 入力を始める前でもOFFにできる
    await page.click('#btn-mangan');
    await expect(page.locator('#mangan-btn-text')).toHaveText('OFF');
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 3 });
    await expect(page.locator('#score-main')).toContainText('3,900');
    // 対象外でもONに戻せる（その場の点数は変わらない）
    await expect(page.locator('#btn-mangan')).toBeEnabled();
    await page.click('#btn-mangan');
    await expect(page.locator('#mangan-btn-text')).toHaveText('ON');
    await expect(page.locator('#score-main')).toContainText('3,900');
    await page.locator('#han-chips button[data-han="4"]').click();
    await expect(page.locator('#score-main')).toContainText('8,000');
    await expect(page.locator('#hand-name')).toHaveText('満貫');
  });

  test('ONのまま対象外に移っても状態が保持され、対象に戻るとまた効く', async ({ page }) => {
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 4 });
    await expect(page.locator('#score-main')).toContainText('8,000');
    await page.locator('#han-chips button[data-han="3"]').click();
    await expect(page.locator('#btn-mangan')).toBeEnabled();
    await expect(page.locator('#mangan-btn-text')).toHaveText('ON');
    await expect(page.locator('#score-main')).toContainText('3,900');
    await page.locator('#han-chips button[data-han="4"]').click();
    await expect(page.locator('#score-main')).toContainText('8,000');
    await expect(page.locator('#hand-name')).toHaveText('満貫');
  });

  // 切り上げ対象は30符4翻と60符3翻の8パターン（親子×ロン/ツモ）。
  // 30符4翻も60符3翻も基本点は1,920で同じなので、点数は一致する。
  const kiriageCases = [
    { dealer: false, tsumo: false, fu: 30, han: 4, off: 7700, on: 8000 },
    { dealer: false, tsumo: true, fu: 30, han: 4, off: 7900, on: 8000, fromChild: 2000, fromDealer: 4000 },
    { dealer: true, tsumo: false, fu: 30, han: 4, off: 11600, on: 12000 },
    { dealer: true, tsumo: true, fu: 30, han: 4, off: 11700, on: 12000, each: 4000 },
    { dealer: false, tsumo: false, fu: 60, han: 3, off: 7700, on: 8000 },
    { dealer: false, tsumo: true, fu: 60, han: 3, off: 7900, on: 8000, fromChild: 2000, fromDealer: 4000 },
    { dealer: true, tsumo: false, fu: 60, han: 3, off: 11600, on: 12000 },
    { dealer: true, tsumo: true, fu: 60, han: 3, off: 11700, on: 12000, each: 4000 },
  ];
  for (const c of kiriageCases) {
    const who = `${c.dealer ? '親' : '子'}・${c.tsumo ? 'ツモ' : 'ロン'}・${c.fu}符・${c.han}翻`;
    test(`切り上げON/OFF: ${who} は ${fmt(c.on)}点 ⇄ ${fmt(c.off)}点になる`, async ({ page }) => {
      await select(page, c);
      await expect(page.locator('#btn-mangan')).toBeEnabled();
      await expect(page.locator('#score-main')).toContainText(fmt(c.on));
      await expect(page.locator('#hand-name')).toHaveText('満貫');
      await page.click('#btn-mangan');
      await expect(page.locator('#score-main')).toContainText(fmt(c.off));
      await expect(page.locator('#hand-name')).toBeEmpty();
      await page.click('#btn-mangan');
      await expect(page.locator('#score-main')).toContainText(fmt(c.on));
      await expect(page.locator('#hand-name')).toHaveText('満貫');
      if (c.tsumo) {
        // #25メモ2.4：ツモ支払い表記（#tsumo-detail）は廃止されたので、存在しないこと
        await expect(page.locator('#tsumo-detail')).toHaveCount(0);
      }
    });
  }

  test('ONでは現在の選択にかかわらず早見表4の対象2組が「満貫」表記になり、OFFで数字に戻る', async ({ page }) => {
    // 未入力でも、30符4翻・60符3翻の親/子セル（広い表＋分割表）がすべて満貫表記
    let cells = await readKiriageCells(page);
    expect(cells).toHaveLength(8);
    expect(cells.every((c) => c.ron === '満貫')).toBe(true);
    expect([...new Set(cells.map((c) => c.tsumo))].sort()).toEqual(['(2,000/4,000)', '(4,000)']);

    // 対象外を選んでも表記は維持される
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 3 });
    cells = await readKiriageCells(page);
    expect(cells.every((c) => c.ron === '満貫')).toBe(true);

    await page.click('#btn-mangan');
    cells = await readKiriageCells(page);
    expect([...new Set(cells.map((c) => c.ron))].sort()).toEqual(['11,600', '7,700']);
    expect([...new Set(cells.map((c) => c.tsumo))].sort()).toEqual(['(2,000/3,900)', '(3,900)']);

    await page.click('#btn-mangan');
    cells = await readKiriageCells(page);
    expect(cells.every((c) => c.ron === '満貫')).toBe(true);
  });

  test('ON/OFFが保存され、Clrでは変わらない', async ({ page }) => {
    await page.click('#btn-mangan');
    await expect(page.locator('#mangan-btn-text')).toHaveText('OFF');
    await page.reload();
    await expect(page.locator('#btn-mangan')).toBeEnabled();
    await expect(page.locator('#mangan-btn-text')).toHaveText('OFF');
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 4 });
    await expect(page.locator('#score-main')).toContainText('7,700');
    await page.click('#btn-clear');
    await expect(page.locator('#score-main')).toHaveText('―');
    await expect(page.locator('#mangan-btn-text')).toHaveText('OFF');

    await page.click('#btn-mangan');
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 4 });
    await expect(page.locator('#score-main')).toContainText('8,000');
    await page.click('#btn-clear');
    await expect(page.locator('#mangan-btn-text')).toHaveText('ON');
    await page.reload();
    await expect(page.locator('#mangan-btn-text')).toHaveText('ON');
  });
});

// ==== 表の表示（Issue #16の仕様：PCは両表常時表示。#5のPC非表示ルールを改訂） ====
test.describe('表の表示（#16・PC）', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(APP_URL);
  });

  test('初期状態ではカード4・カード5の両方が表示される', async ({ page }) => {
    await expect(page.locator('#panel-table4')).toBeVisible();
    await expect(page.locator('#panel-table5')).toBeVisible();
  });

  test('早見表の110符×1翻セルは不成立表示（—）になる', async ({ page }) => {
    // #40：110符×1翻は成立しないため、20符・25符の1翻セルと同じ「—」表示にする
    // 9列版：110符の行にある「—」は親1翻・子1翻の2セルだけ
    const wideRow = page.locator('#panel-table4 .score-wide tbody tr', { has: page.locator('th.fu-cell', { hasText: '110符' }) });
    await expect(wideRow.locator('td .none')).toHaveText(['—', '—']);
    // 分割版：親表・子表それぞれ、110符の行の先頭（1翻）セルが「—」
    for (const block of await page.locator('#panel-table4 .split-block').all()) {
      const row = block.locator('tbody tr', { has: page.locator('th.fu-cell', { hasText: '110符' }) });
      await expect(row.locator('td').first().locator('.none')).toHaveText('—');
    }
    // 110符×2翻のセルは従来どおり点数が載っている（巻き込まない）
    await expect(wideRow.locator('td').nth(2)).toContainText('10,600');
  });

  test('1〜4翻の結果でも両方の表が表示されたまま', async ({ page }) => {
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 3 });
    await expect(page.locator('#panel-table4')).toBeVisible();
    await expect(page.locator('#panel-table5')).toBeVisible();
  });

  test('3・4翻の満貫（40符4翻）でも両方の表が表示されたまま', async ({ page }) => {
    await select(page, { dealer: true, tsumo: true, fu: 40, han: 4 });
    await expect(page.locator('#panel-table4')).toBeVisible();
    await expect(page.locator('#panel-table5')).toBeVisible();
  });

  test('切り上げONの30符4翻でも両方の表が表示されたまま', async ({ page }) => {
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 4 });
    await expect(page.locator('#mangan-btn-text')).toHaveText('ON');
    await expect(page.locator('#panel-table4')).toBeVisible();
    await expect(page.locator('#panel-table5')).toBeVisible();
  });

  test('5翻以上でも両方の表が表示されたまま', async ({ page }) => {
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 5 });
    await expect(page.locator('#panel-table4')).toBeVisible();
    await expect(page.locator('#panel-table5')).toBeVisible();
  });

  test('条件を変えて対象が移っても、両方の表が表示されたまま', async ({ page }) => {
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 5 });
    await expect(page.locator('#panel-table4')).toBeVisible();
    await page.locator('#han-chips button[data-han="3"]').click();
    await expect(page.locator('#panel-table4')).toBeVisible();
    await expect(page.locator('#panel-table5')).toBeVisible();
  });

  test('入力Clearの後も両方の表が表示されたまま', async ({ page }) => {
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 5 });
    await expect(page.locator('#panel-table5')).toBeVisible();
    await page.click('#btn-clear');
    await expect(page.locator('#panel-table4')).toBeVisible();
    await expect(page.locator('#panel-table5')).toBeVisible();
  });

  test('入力途中（未完了）では両方の表が表示されたまま', async ({ page }) => {
    await page.click('#btn-child');
    await page.click('#btn-ron');
    await expect(page.locator('#panel-table4')).toBeVisible();
    await expect(page.locator('#panel-table5')).toBeVisible();
  });
});

test.describe('表の表示/非表示（スマホ・#5の仕様を#16で継続）', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test.beforeEach(async ({ page }) => {
    await page.goto(APP_URL);
  });

  test('子の結果ではカード4の子表だけが残り、親表とカード5が消える', async ({ page }) => {
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 3 });
    await page.locator('[data-mode="table"]').click();
    const koBlock = page.locator('#panel-table4 .split-block', { has: page.locator('.band-head', { hasText: '子' }) });
    const oyaBlock = page.locator('#panel-table4 .split-block', { has: page.locator('.band-head', { hasText: '親' }) });
    await expect(koBlock).toBeVisible();
    await expect(oyaBlock).toBeHidden();
    await expect(page.locator('#panel-table5')).toBeHidden();
  });

  test('親の5翻ではカード5の親表だけが残り、子表とカード4が消える', async ({ page }) => {
    await select(page, { dealer: true, tsumo: false, fu: 30, han: 5 });
    await page.locator('[data-mode="table"]').click();
    const oyaBlock = page.locator('#panel-table5 .split-block', { has: page.locator('.band-head', { hasText: '親' }) });
    const koBlock = page.locator('#panel-table5 .split-block', { has: page.locator('.band-head', { hasText: '子' }) });
    await expect(oyaBlock).toBeVisible();
    await expect(koBlock).toBeHidden();
    await expect(page.locator('#panel-table4')).toBeHidden();
  });
});

test.describe('ハイライト整理（#4の仕様）', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(APP_URL);
  });

  test('40符4翻（満貫）では早見表4だけがハイライトし、早見表5はハイライトしない', async ({ page }) => {
    await select(page, { dealer: false, tsumo: false, fu: 40, han: 4 });
    await expect(page.locator('#hand-name')).toHaveText('満貫');
    await expect(page.locator('#panel-table4 .score-wide .guide-cross')).toHaveCount(1);
    // #4で廃止した「両方ハイライト」の再発防止（消した振る舞いの negative アサーション）
    await expect(page.locator('#panel-table5 .guide-cross')).toHaveCount(0);
    await expect(page.locator('#panel-table5 td.is-highlight')).toHaveCount(0);
  });

  test('切り上げONの30符4翻でも早見表5はハイライトしない', async ({ page }) => {
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 4 });
    await expect(page.locator('#mangan-btn-text')).toHaveText('ON');
    await expect(page.locator('#hand-name')).toHaveText('満貫');
    await expect(page.locator('#panel-table4 .score-wide .guide-cross')).toHaveCount(1);
    await expect(page.locator('#panel-table5 .guide-cross')).toHaveCount(0);
    await expect(page.locator('#panel-table5 td.is-highlight')).toHaveCount(0);
  });

  test('5翻以上では従来通り早見表5だけがハイライトする', async ({ page }) => {
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 5 });
    await expect(page.locator('#hand-name')).toHaveText('満貫');
    await expect(page.locator('#panel-table5 .score-wide .guide-cross')).toHaveCount(1);
    await expect(page.locator('#panel-table4 .guide-cross')).toHaveCount(0);
  });
});

// ==== ボタン制御（Issue #6の仕様） ====
test.describe('ボタン制御（#6の仕様）', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(APP_URL);
  });

  test('初期状態では親/子だけが押せる', async ({ page }) => {
    await expect(page.locator('#btn-dealer')).toBeEnabled();
    await expect(page.locator('#btn-child')).toBeEnabled();
    await expect(page.locator('#btn-ron')).toBeDisabled();
    await expect(page.locator('#btn-tsumo')).toBeDisabled();
    await expect(page.locator('#fu-chips button[data-fu="30"]')).toBeDisabled();
    await expect(page.locator('#han-chips button[data-han="3"]')).toBeDisabled();
  });

  test('段を選ぶごとに次の段だけが解放される', async ({ page }) => {
    await page.click('#btn-child');
    await expect(page.locator('#btn-ron')).toBeEnabled();
    await expect(page.locator('#fu-chips button[data-fu="30"]')).toBeDisabled();
    await expect(page.locator('#han-chips button[data-han="3"]')).toBeDisabled();
    await page.click('#btn-ron');
    await expect(page.locator('#fu-chips button[data-fu="30"]')).toBeEnabled();
    await expect(page.locator('#han-chips button[data-han="3"]')).toBeDisabled();
    await page.locator('#fu-chips button[data-fu="30"]').click();
    await expect(page.locator('#han-chips button[data-han="3"]')).toBeEnabled();
  });

  test('案A：上の段を変更しても下の段の選択が保持される', async ({ page }) => {
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 3 });
    await expect(page.locator('#score-main')).toContainText('3,900');
    await page.click('#btn-dealer');
    // 親に変えても30符・3翻は残り、親・ロン・30符・3翻の点数になる
    await expect(page.locator('#fu-chips button[data-fu="30"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#han-chips button[data-han="3"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#score-main')).toContainText('5,800');
  });

  test('入力Clearで親/子だけが押せる状態に戻る', async ({ page }) => {
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 3 });
    await page.click('#btn-clear');
    await expect(page.locator('#btn-child')).toBeEnabled();
    await expect(page.locator('#btn-ron')).toBeDisabled();
    await expect(page.locator('#fu-chips button[data-fu="30"]')).toBeDisabled();
    await expect(page.locator('#han-chips button[data-han="3"]')).toBeDisabled();
  });
});

// ==== TIPS表示（Issue #11の仕様） ====
test.describe('TIPS表示（#11の仕様）', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(APP_URL);
  });

  test('ロン選択中は、押せない20符ボタン自身にTIPSが出る', async ({ page }) => {
    await page.click('#btn-child');
    await page.click('#btn-ron');
    await page.locator('#fu-chips button[data-fu="20"]').hover();
    const tip = page.locator('#tip-fu-20');
    await expect(tip).toBeVisible();
    await expect(tip).toHaveText('20符はピンフツモの場合のみ成立します。ロンでは20符を選べません。');
  });

  test('ツモ選択中（20符が選べる状態）では20符にTIPSは出ない', async ({ page }) => {
    await page.click('#btn-child');
    await page.click('#btn-tsumo');
    await page.locator('#fu-chips button[data-fu="20"]').hover();
    await expect(page.locator('#tip-fu-20')).toBeHidden();
  });

  test('初期状態（順番制御でロック中）は20符にTIPSは出ない', async ({ page }) => {
    await page.locator('#fu-chips button[data-fu="20"]').hover();
    await expect(page.locator('#tip-fu-20')).toBeHidden();
  });

  test('20符選択中は、押せない1翻ボタン自身にTIPSが出る', async ({ page }) => {
    await select(page, { dealer: false, tsumo: true, fu: 20, han: 2 });
    await page.locator('#han-chips button[data-han="1"]').hover();
    const tip = page.locator('#tip-han-1');
    await expect(tip).toBeVisible();
    await expect(tip).toHaveText('20符はピンフツモ(2翻)の場合のみ成立します。1翻は選べません。');
  });

  test('25符選択中は、1翻のTIPSが25符用の文言になる', async ({ page }) => {
    await page.click('#btn-child');
    await page.click('#btn-tsumo');
    await page.locator('#fu-chips button[data-fu="25"]').click();
    await page.locator('#han-chips button[data-han="1"]').hover();
    const tip = page.locator('#tip-han-1');
    await expect(tip).toBeVisible();
    await expect(tip).toHaveText('25符は七対子(2翻)の場合のみ成立します。1翻は選べません。');
  });

  test('110符選択中は、1翻のTIPSが110符用の文言になる', async ({ page }) => {
    await page.click('#btn-child');
    await page.click('#btn-tsumo');
    await page.locator('#fu-chips button[data-fu="110"]').click();
    await page.locator('#han-chips button[data-han="1"]').hover();
    const tip = page.locator('#tip-han-1');
    await expect(tip).toBeVisible();
    await expect(tip).toHaveText('110符になる手は必ず2翻以上の役を含みます。1翻は選べません。');
  });

  test('1翻が選べる状態（30符）では1翻にTIPSは出ない', async ({ page }) => {
    await page.click('#btn-child');
    await page.click('#btn-ron');
    await page.locator('#fu-chips button[data-fu="30"]').click();
    await page.locator('#han-chips button[data-han="1"]').hover();
    await expect(page.locator('#tip-han-1')).toBeHidden();
  });

  test('ロンボタン自身のTIPSは廃止された', async ({ page }) => {
    await expect(page.locator('#tip-ron')).toHaveCount(0);
  });
});

// ==== UI調整メモ2（Issue #27）の仕様 ====
test.describe('内訳表示（#27・2.6）', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(APP_URL);
  });

  test('内訳スイッチの初期値はON', async ({ page }) => {
    await expect(page.locator('#btn-breakdown')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#breakdown-btn-text')).toHaveText('ON');
  });

  test('切上げOFFの子ツモ30符4翻で共通部と支払い表が出る', async ({ page }) => {
    // 初期値ON（#43）なので、基本点1,920の経路を見るために先にOFFにする
    await page.click('#btn-mangan');
    await select(page, { dealer: false, tsumo: true, fu: 30, han: 4 });
    await expect(page.locator('#display-breakdown')).toBeVisible();
    await expect(page.locator('#bd-common')).toContainText('基本点: 30 × 2(4+2) = 1,920');
    const rows = page.locator('#bd-rows tr');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText('子');
    await expect(rows.nth(0)).toContainText('2,000');
    await expect(rows.nth(1)).toContainText('親');
    await expect(rows.nth(1)).toContainText('3,900');
  });

  test('満貫切上げONでは共通部に矢印とタグが出る', async ({ page }) => {
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 4 });
    await expect(page.locator('#mangan-btn-text')).toHaveText('ON');
    await expect(page.locator('#bd-common')).toContainText('1,920 → 2,000');
    await expect(page.locator('#bd-common .bd-tag')).toHaveText('満貫切上げ');
  });

  test('6翻（跳満）では共通部が「翻数で決定」になる', async ({ page }) => {
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 6 });
    await expect(page.locator('#bd-common')).toContainText('翻数で決定');
    await expect(page.locator('#bd-rows tr')).toHaveCount(1);
  });

  test('内訳をOFFにすると中央の内訳が消える', async ({ page }) => {
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 3 });
    await expect(page.locator('#display-breakdown')).toBeVisible();
    await page.click('#btn-breakdown');
    await expect(page.locator('#display-breakdown')).toBeHidden();
  });
});

test.describe('ヒント位置の固定（#27・2.3）', () => {
  test('親/子を選んでもヒントの縦位置が動かない', async ({ page }) => {
    await page.goto(APP_URL);
    await page.evaluate(() => document.fonts.ready);
    // ヒントは内訳OFFのときに出る（#29・2.8）ので、まず内訳を切る
    await page.click('#btn-breakdown');
    await expect(page.locator('#display-hint')).toContainText('親 / 子');
    const before = await page.locator('#display-hint').boundingBox();
    await page.click('#btn-child');
    const after = await page.locator('#display-hint').boundingBox();
    expect(Math.abs(after.y - before.y)).toBeLessThan(1);
  });
});

test.describe('スマホ早見表の全パターン表示（#27・2.4）', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test.beforeEach(async ({ page }) => {
    await page.goto(APP_URL);
  });

  test('未選択のまま早見表を開くと両表が見え、出し分けも効いていない', async ({ page }) => {
    await page.locator('[data-mode="table"]').click();
    await expect(page.locator('#panel-table4')).toBeVisible();
    await expect(page.locator('#panel-table5')).toBeVisible();
    await expect(page.locator('.tables-area')).toHaveAttribute('data-how', '');
  });

  test('入力途中（ロンだけ選択）でも両表が見える', async ({ page }) => {
    await page.click('#btn-child');
    await page.click('#btn-ron');
    await page.locator('[data-mode="table"]').click();
    await expect(page.locator('#panel-table4')).toBeVisible();
    await expect(page.locator('#panel-table5')).toBeVisible();
    await expect(page.locator('.tables-area')).toHaveAttribute('data-how', '');
  });
});

test.describe('スマホのClear（#27・2.5）', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('早見表モードでClearを押すと入力モードに戻る', async ({ page }) => {
    await page.goto(APP_URL);
    await page.locator('[data-mode="table"]').click();
    await expect(page.locator('.layout-main')).toHaveAttribute('data-mode', 'table');
    await page.click('#btn-clear');
    await expect(page.locator('.layout-main')).toHaveAttribute('data-mode', 'input');
  });
});

test.describe('スマホ表の見出し固定（#27・2.1）', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('分割表の見出しがstickyになっている', async ({ page }) => {
    await page.goto(APP_URL);
    const pos = await page
      .locator('#panel-table4 .score-split .full-table thead th')
      .first()
      .evaluate((el) => getComputedStyle(el).position);
    expect(pos).toBe('sticky');
  });
});

// ==== UI調整メモ3（Issue #29）の仕様 ====
test.describe('内訳の随時反映（#29・2.8）', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(APP_URL);
  });

  test('親/子・ロン/ツモを決めると払う人と倍率が入り、符・翻で式と支払いが埋まる', async ({ page }) => {
    // 初期値ON（#43）なので、基本点1,920の経路を見るために先にOFFにする
    await page.click('#btn-mangan');
    await page.click('#btn-child');
    await page.click('#btn-tsumo');
    const rows = page.locator('#bd-rows tr');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText('子');
    await expect(rows.nth(0)).toContainText('×1');
    await expect(rows.nth(1)).toContainText('親');
    await expect(rows.nth(1)).toContainText('×2');
    await expect(page.locator('#bd-common')).toContainText('基本点: 符 × 2(翻+2) = ―');
    await page.locator('#fu-chips button[data-fu="30"]').click();
    await expect(page.locator('#bd-common')).toContainText('基本点: 30 × 2(翻+2) = ―');
    await page.locator('#han-chips button[data-han="4"]').click();
    await expect(page.locator('#bd-common')).toContainText('基本点: 30 × 2(4+2) = 1,920');
    await expect(rows.nth(0)).toContainText('1,920');
    await expect(rows.nth(0)).toContainText('2,000');
    await expect(rows.nth(1)).toContainText('3,840');
    await expect(rows.nth(1)).toContainText('3,900');
  });

  test('5翻以上は翻を選んだ時点で支払いまで埋まる（符は不要）', async ({ page }) => {
    await page.click('#btn-child');
    await page.click('#btn-ron');
    await page.locator('#fu-chips button[data-fu="30"]').click();
    await page.locator('#han-chips button[data-han="5"]').click();
    await expect(page.locator('#bd-common')).toContainText('翻数で決定');
    await expect(page.locator('#bd-rows tr')).toHaveCount(1);
    await expect(page.locator('#bd-rows tr').nth(0)).toContainText('8,000');
  });

  test('内訳OFFの入力途中はヒントが出て、内訳は出ない', async ({ page }) => {
    await page.click('#btn-breakdown');
    await page.click('#btn-child');
    await expect(page.locator('#display-breakdown')).toBeHidden();
    await expect(page.locator('#display-hint')).toContainText('ロン / ツモ');
  });
});

test.describe('結果行の符表示（#29・2.6）', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(APP_URL);
  });

  test('4翻までは符・翻、5翻以上は翻だけを表示する', async ({ page }) => {
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 4 });
    await expect(page.locator('#fu-han')).toHaveText('30符4翻');
    await page.locator('#han-chips button[data-han="5"]').click();
    await expect(page.locator('#fu-han')).toHaveText('5翻');
    await page.locator('#han-chips button[data-han="13"]').click();
    await expect(page.locator('#fu-han')).toHaveText('13翻以上');
  });
});

test.describe('早見表の注釈削除（#29・2.3）', () => {
  test('表4・表5に（平和ツモ）（七対子）の注釈が無い', async ({ page }) => {
    await page.goto(APP_URL);
    await expect(page.locator('#panel-table4')).not.toContainText('（平和ツモ）');
    await expect(page.locator('#panel-table4')).not.toContainText('（七対子）');
    await expect(page.locator('#panel-table5')).not.toContainText('（平和ツモ）');
    await expect(page.locator('#panel-table5')).not.toContainText('（七対子）');
    // 符そのものの表示は残る
    await expect(page.locator('#panel-table4 .fu-cell').first()).toContainText('20符');
  });
});

test.describe('内訳の数字の中央ぞろえ（#29・2.7／2.9）', () => {
  test('払う人・基本点×倍率・支払いの列が中央ぞろえ', async ({ page }) => {
    await page.goto(APP_URL);
    await select(page, { dealer: false, tsumo: true, fu: 30, han: 4 });
    const aligns = await page.evaluate(() => {
      const payer = document.querySelector('#bd-rows td.bd-c-payer');
      const prod = document.querySelector('#bd-rows td.bd-c-prod');
      const pay = document.querySelector('#bd-rows td.bd-c-pay');
      return [
        getComputedStyle(payer).textAlign,
        getComputedStyle(prod).textAlign,
        getComputedStyle(pay).textAlign
      ];
    });
    expect(aligns).toEqual(['center', 'center', 'center']);
  });
});

test.describe('ボタンの長押しUI抑止（#29・2.2）', () => {
  test('ボタンはテキスト選択が無効になっている', async ({ page }) => {
    await page.goto(APP_URL);
    const us = await page.evaluate(() => {
      const chip = document.querySelector('#fu-chips button');
      const clear = document.querySelector('#btn-clear');
      return [getComputedStyle(chip).userSelect, getComputedStyle(clear).userSelect];
    });
    expect(us).toEqual(['none', 'none']);
  });
});

test.describe('スマホ：内訳切替でモードUIが伸縮しない（#29・2.1）', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('内訳ON/OFFでモードストリップとスイッチの幅が変わらない', async ({ page }) => {
    await page.goto(APP_URL);
    await page.evaluate(() => document.fonts.ready);
    const w = () => page.evaluate(() => ({
      strip: document.querySelector('.mode-strip').getBoundingClientRect().width,
      sw: document.querySelector('#btn-breakdown').getBoundingClientRect().width
    }));
    const on = await w();
    await page.click('#btn-breakdown');
    const off = await w();
    expect(Math.abs(off.strip - on.strip)).toBeLessThan(0.5);
    expect(Math.abs(off.sw - on.sw)).toBeLessThan(0.5);
  });
});

test.describe('スマホ表の固定見出しの隙間（#29・2.4／2.5）', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('バンド行と見出し行の間に隙間が無い（バンドは表の見出し行。#49で移行）', async ({ page }) => {
    await page.goto(APP_URL);
    await page.locator('[data-mode="table"]').click();
    const m = await page.evaluate(() => {
      // スクロール役はカード自身（Issue #42・2.12）
      const card = document.querySelector('.tables-card');
      card.scrollTop = 500;
      const band = document.querySelector('#panel-table4 .score-split .full-table thead tr:first-child th');
      const head = document.querySelector('#panel-table4 .score-split .full-table thead tr:nth-child(2) th');
      const bb = band.getBoundingClientRect();
      const hb = head.getBoundingClientRect();
      return { gap: hb.top - bb.bottom };
    });
    // 固定時も静止時の積み上げと一致し、隙間も重なりもない
    expect(Math.abs(m.gap)).toBeLessThanOrEqual(0.6);
  });
});

test.describe('早見表の行の高さ（#29・2.11）', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('ハイライト状態の分割表は全行が同じ高さ', async ({ page }) => {
    await page.goto(APP_URL);
    // KTNのQAケース：親・ロン・110符・2翻
    await select(page, { dealer: true, tsumo: false, fu: 110, han: 2 });
    await page.locator('[data-mode="table"]').click();
    const heights = await page.evaluate(() => {
      const t = [...document.querySelectorAll('.score-split .full-table')].find((x) => x.offsetParent);
      return [...t.tBodies[0].rows].map((r) => r.getBoundingClientRect().height);
    });
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1);
  });

  test('PCの広い表も全行が同じ高さ', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(APP_URL);
    const heights = await page.evaluate(() => {
      const t = document.querySelector('#panel-table4 .score-wide .full-table');
      return [...t.tBodies[0].rows].map((r) => r.getBoundingClientRect().height);
    });
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1);
  });
});

test.describe('内訳の枠の位置（#29・2.12）', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('数え役満でも翻を選んだときに内訳の枠と結果行の高さが動かない', async ({ page }) => {
    await page.goto(APP_URL);
    await page.evaluate(() => document.fonts.ready);
    await page.click('#btn-child');
    await page.click('#btn-ron');
    await page.locator('#fu-chips button[data-fu="110"]').click();
    const before = await page.evaluate(() => ({
      bdY: document.querySelector('.breakdown').getBoundingClientRect().y,
      botH: document.querySelector('.result-bottom').getBoundingClientRect().height
    }));
    await page.locator('#han-chips button[data-han="13"]').click();
    const after = await page.evaluate(() => ({
      bdY: document.querySelector('.breakdown').getBoundingClientRect().y,
      botH: document.querySelector('.result-bottom').getBoundingClientRect().height
    }));
    expect(Math.abs(after.bdY - before.bdY)).toBeLessThan(1);
    expect(Math.abs(after.botH - before.botH)).toBeLessThan(1);
  });

  test('下段の結果行が大きくなっても内訳の枠は動かない（上端基準の固定配置）', async ({ page }) => {
    await page.goto(APP_URL);
    await page.evaluate(() => document.fonts.ready);
    // 満貫（役名が出る状態）にしてから、役名の文字を人為的に大きくして
    // 下段の行を膨らませる。中央ぞろえ配置では枠が押し上げられるが、
    // 上端基準の固定配置では動かないことを確認する
    await select(page, { dealer: false, tsumo: false, fu: 40, han: 4 });
    const before = await page.evaluate(
      () => document.querySelector('.breakdown').getBoundingClientRect().y
    );
    await page.evaluate(() => {
      document.getElementById('hand-name').style.fontSize = '4rem';
    });
    const after = await page.evaluate(
      () => document.querySelector('.breakdown').getBoundingClientRect().y
    );
    expect(Math.abs(after - before)).toBeLessThan(1);
  });
});

test.describe('見出しバンドと表の幅（#29・2.13）', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('バンド行は表の見出し行で、幅は表と一致する（#49で表に取り込み）', async ({ page }) => {
    await page.goto(APP_URL);
    await page.locator('[data-mode="table"]').click();
    const m = await page.evaluate(() => {
      const head = [...document.querySelectorAll('.score-split .band-head')].find((x) => x.offsetParent);
      const table = head.closest('table');
      return {
        headW: head.getBoundingClientRect().width,
        tableW: table.getBoundingClientRect().width,
        shadow: getComputedStyle(table).boxShadow
      };
    });
    // バンドのセルは表の内側にあるため、表の幅から外れない。
    // 外周は影ではなく表自身の border で引く（Issue #49）
    expect(m.headW).toBeLessThanOrEqual(m.tableW + 0.5);
    expect(m.shadow).toBe('none');
  });
});

// ==== スコアシート（Issue #17）の仕様 ====
test.describe('スコアシート（#17）', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(APP_URL);
    await page.locator('[data-mode="score"]').click();
    await expect(page.locator('#panel-score')).toBeVisible();
  });

  const cell = (page, row, player) =>
    page.locator(`.score-cell[data-row="${row}"][data-player="${player}"]`);

  test('初期10行で、行ラベルは1局目〜10局目、ツールバーに3ボタンある', async ({ page }) => {
    await expect(page.locator('#score-rows tr')).toHaveCount(10);
    await expect(page.locator('#score-rows tr').first().locator('.score-row-label')).toHaveText('1局目');
    await expect(page.locator('#score-rows tr').last().locator('.score-row-label')).toHaveText('10局目');
    await expect(page.locator('.score-cell')).toHaveCount(40);
    await expect(page.locator('#btn-score-add-row')).toHaveText('行追加');
    await expect(page.locator('#btn-score-export')).toHaveText('Export');
    await expect(page.locator('#btn-score-clear')).toHaveText('Clear');
  });

  test('保存しない旨の注記は表示されない（Export可能になったため削除）', async ({ page }) => {
    await expect(page.locator('.score-note')).toHaveCount(0);
    await expect(page.locator('#panel-score')).not.toContainText('保存されません');
  });

  test('名前の初期値はプレイヤー1〜4で、編集できる', async ({ page }) => {
    await expect(page.locator('#score-name-0')).toHaveValue('プレイヤー1');
    await expect(page.locator('#score-name-1')).toHaveValue('プレイヤー2');
    await expect(page.locator('#score-name-2')).toHaveValue('プレイヤー3');
    await expect(page.locator('#score-name-3')).toHaveValue('プレイヤー4');
    await page.locator('#score-name-0').fill('KTN');
    await expect(page.locator('#score-name-0')).toHaveValue('KTN');
  });

  test('収支を入れると合計（符号つき・小数第1位）と順位が自動計算される', async ({ page }) => {
    await cell(page, 0, 0).fill('+63.5');
    await cell(page, 0, 1).fill('-39.8');
    await cell(page, 1, 0).fill('10');
    await expect(page.locator('#score-total-0')).toHaveText('+73.5');
    await expect(page.locator('#score-total-1')).toHaveText('-39.8');
    await expect(page.locator('#score-total-2')).toHaveText('+0.0');
    await expect(page.locator('#score-rank-0')).toHaveText('1位');
    await expect(page.locator('#score-rank-1')).toHaveText('4位');
    await expect(page.locator('#score-rank-2')).toHaveText('2位');
    await expect(page.locator('#score-rank-3')).toHaveText('2位');
  });

  test('同点は同順位になる', async ({ page }) => {
    await cell(page, 0, 0).fill('10');
    await cell(page, 0, 1).fill('10.0');
    await expect(page.locator('#score-total-0')).toHaveText('+10.0');
    await expect(page.locator('#score-total-1')).toHaveText('+10.0');
    await expect(page.locator('#score-rank-0')).toHaveText('1位');
    await expect(page.locator('#score-rank-1')).toHaveText('1位');
    await expect(page.locator('#score-rank-2')).toHaveText('3位');
  });

  test('空欄は0として数える', async ({ page }) => {
    await cell(page, 0, 0).fill('-5');
    await expect(page.locator('#score-total-0')).toHaveText('-5.0');
    await expect(page.locator('#score-total-1')).toHaveText('+0.0');
    await expect(page.locator('#score-rank-1')).toHaveText('1位');
    await expect(page.locator('#score-rank-0')).toHaveText('4位');
  });

  test('マイナスは記号をそのまま打てる（専用ボタンなし）', async ({ page }) => {
    await cell(page, 0, 1).fill('-39.8');
    await expect(cell(page, 0, 1)).toHaveValue('-39.8');
    await expect(page.locator('#score-total-1')).toHaveText('-39.8');
  });

  test('数字以外は空欄扱いになる', async ({ page }) => {
    await cell(page, 0, 0).fill('abc');
    await expect(cell(page, 0, 0)).toHaveValue('');
    await expect(page.locator('#score-total-0')).toHaveText('+0.0');
  });

  test('小数の合計は誤差なく計算される（0.1＋0.2＝0.3）', async ({ page }) => {
    await cell(page, 0, 0).fill('0.1');
    await cell(page, 1, 0).fill('0.2');
    await expect(page.locator('#score-total-0')).toHaveText('+0.3');
  });

  test('10行すべてに入力でき、合計に反映される', async ({ page }) => {
    for (let r = 0; r < 10; r++) await cell(page, r, 0).fill('1');
    await expect(page.locator('#score-total-0')).toHaveText('+10.0');
  });

  test('Clearを押してもスコアシートの内容は消えない', async ({ page }) => {
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 3 });
    await expect(page.locator('#score-main')).toContainText('3,900');
    await cell(page, 0, 0).fill('+63.5');
    await page.locator('#score-name-0').fill('KTN');
    await page.click('#btn-clear');
    // 電卓側はリセットされる
    await expect(page.locator('#score-main')).toHaveText('―');
    // スコアシートはそのまま残る
    await expect(cell(page, 0, 0)).toHaveValue('+63.5');
    await expect(page.locator('#score-total-0')).toHaveText('+63.5');
    await expect(page.locator('#score-name-0')).toHaveValue('KTN');
  });

  test('保存しないので、再読み込みすると内容が消える', async ({ page }) => {
    await cell(page, 0, 0).fill('+63.5');
    await page.reload();
    await page.locator('[data-mode="score"]').click();
    await expect(cell(page, 0, 0)).toHaveValue('');
    await expect(page.locator('#score-total-0')).toHaveText('+0.0');
  });
});

// ==== スコアシート（Issue #17 ブラッシュアップ）の仕様 ====
test.describe('スコアシート（#17 ブラッシュアップ）', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(APP_URL);
    await page.locator('[data-mode="score"]').click();
    await expect(page.locator('#panel-score')).toBeVisible();
  });

  const cell = (page, row, player) =>
    page.locator(`.score-cell[data-row="${row}"][data-player="${player}"]`);
  const option = (page, label) =>
    page.locator('.sheet-dialog-options button', { hasText: label });

  test('行追加で行が増え、行番号が自動で続く', async ({ page }) => {
    await page.locator('#btn-score-add-row').click();
    await page.locator('#btn-score-add-row').click();
    await expect(page.locator('#score-rows tr')).toHaveCount(12);
    await expect(page.locator('#score-rows tr').last().locator('.score-row-label')).toHaveText('12局目');
    await cell(page, 11, 0).fill('5');
    await expect(page.locator('#score-total-0')).toHaveText('+5.0');
  });

  test('行追加は53行が上限で、ボタンが無効になる', async ({ page }) => {
    await page.evaluate(() => {
      const btn = document.getElementById('btn-score-add-row');
      for (let i = 0; i < 60; i++) btn.click();
    });
    await expect(page.locator('#score-rows tr')).toHaveCount(53);
    await expect(page.locator('#score-rows tr').last().locator('.score-row-label')).toHaveText('53局目');
    await expect(page.locator('#btn-score-add-row')).toBeDisabled();
  });

  test('53行の上限では行追加ボタンにツールチップが出せる状態になる', async ({ page }) => {
    await page.evaluate(() => {
      const btn = document.getElementById('btn-score-add-row');
      for (let i = 0; i < 60; i++) btn.click();
    });
    // 上限に達するまではチップは有効化されない
    await expect(page.locator('#score-add-wrap')).toHaveClass(/tip-active/);
    await expect(page.locator('#tip-score-max-rows')).toHaveText(
      '雀聖・阿佐田哲也の著書「東一局五十二本場」にあやかり53行が上限です。'
    );
    await page.locator('#score-add-wrap').hover();
    await expect(page.locator('#tip-score-max-rows')).toBeVisible();
  });

  test('上限未満では行追加のツールチップは有効化されない', async ({ page }) => {
    await expect(page.locator('#score-add-wrap')).not.toHaveClass(/tip-active/);
  });

  test('シートClear「スコアのみ」は値だけ消して名前と行数を残す', async ({ page }) => {
    await page.locator('#score-name-0').fill('KTN');
    await page.locator('#btn-score-add-row').click();
    await cell(page, 0, 0).fill('+63.5');
    await page.locator('#btn-score-clear').click();
    await expect(page.locator('#sheet-dialog-title')).toHaveText('どの範囲を削除しますか？');
    await option(page, 'スコアのみ').click();
    await expect(page.locator('#sheet-dialog-title')).toHaveText('「スコアのみ」を削除しますか？');
    await option(page, '削除する').click();
    await expect(page.locator('#sheet-dialog')).toBeHidden();
    await expect(cell(page, 0, 0)).toHaveValue('');
    await expect(page.locator('#score-total-0')).toHaveText('+0.0');
    await expect(page.locator('#score-name-0')).toHaveValue('KTN');
    await expect(page.locator('#score-rows tr')).toHaveCount(11);
  });

  test('シートClear「プレイヤー名のみ」は名前だけ初期値に戻す', async ({ page }) => {
    await page.locator('#score-name-0').fill('KTN');
    await cell(page, 0, 0).fill('+63.5');
    await page.locator('#btn-score-clear').click();
    await option(page, 'プレイヤー名のみ').click();
    await option(page, '削除する').click();
    await expect(page.locator('#score-name-0')).toHaveValue('プレイヤー1');
    await expect(cell(page, 0, 0)).toHaveValue('+63.5');
    await expect(page.locator('#score-total-0')).toHaveText('+63.5');
  });

  test('シートClear「初期状態に戻す」は行数も10行に戻す', async ({ page }) => {
    await page.locator('#score-name-0').fill('KTN');
    await page.locator('#btn-score-add-row').click();
    await page.locator('#btn-score-add-row').click();
    await cell(page, 11, 0).fill('5');
    await page.locator('#btn-score-clear').click();
    await option(page, '初期状態に戻す').click();
    await option(page, '削除する').click();
    await expect(page.locator('#score-rows tr')).toHaveCount(10);
    await expect(page.locator('#score-name-0')).toHaveValue('プレイヤー1');
    await expect(page.locator('#score-total-0')).toHaveText('+0.0');
  });

  test('シートClearの再確認で「戻る」を選ぶと範囲選択に戻る', async ({ page }) => {
    await cell(page, 0, 0).fill('+63.5');
    await page.locator('#btn-score-clear').click();
    await option(page, 'スコアのみ').click();
    await page.locator('#sheet-dialog-cancel').click();
    await expect(page.locator('#sheet-dialog-title')).toHaveText('どの範囲を削除しますか？');
    await expect(cell(page, 0, 0)).toHaveValue('+63.5');
  });

  test('電卓側のボタンは「Clr」表記で、PCではシート表示中も押せる', async ({ page }) => {
    await expect(page.locator('#btn-clear')).toHaveText('Clr');
    await expect(page.locator('#btn-clear')).toBeEnabled();
  });

  test('Exportダイアログは PDF出力／テキスト（サマリ）／CSV の順（PC）', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window.navigator, 'share', { value: undefined, configurable: true });
      Object.defineProperty(window.navigator, 'canShare', { value: undefined, configurable: true });
    });
    await page.reload();
    await page.locator('[data-mode="score"]').click();
    await page.locator('#btn-score-export').click();
    await expect(page.locator('#sheet-dialog-title')).toHaveText('どの方法で出力しますか？');
    const labels = await page.locator('.sheet-dialog-options button').allTextContents();
    expect(labels).toEqual(['PDF出力', 'テキスト（サマリ）', 'CSV']);
  });

  test('テキスト（サマリ）は共有が使える環境でもアプリ内ダイアログで表示する', async ({ page }) => {
    // 共有APIがある環境を装っても、共有シートは挟まずダイアログになる
    await page.addInitScript(() => {
      window.__shareCalls = 0;
      Object.defineProperty(window.navigator, 'share', {
        value: () => { window.__shareCalls++; return Promise.resolve(); },
        configurable: true,
      });
      Object.defineProperty(window.navigator, 'canShare', { value: () => false, configurable: true });
    });
    await page.reload();
    await page.locator('[data-mode="score"]').click();
    await cell(page, 0, 0).fill('+63.5');
    await cell(page, 0, 1).fill('-39.8');
    await page.locator('#btn-score-export').click();
    await option(page, 'テキスト（サマリ）').click();
    await expect(page.locator('#sheet-dialog-title')).toHaveText('テキスト（サマリ）');
    await expect(page.locator('#sheet-dialog-text')).toContainText('1位 プレイヤー1 +63.5');
    await expect(page.locator('#sheet-dialog-text')).toContainText('4位 プレイヤー2 -39.8');
    const shareCalls = await page.evaluate(() => window.__shareCalls);
    expect(shareCalls).toBe(0);
    // ダイアログにはコピー手段がある
    await expect(option(page, 'コピーする')).toBeVisible();
  });

  test('CSVは共有できる環境では、スマホでは共有だけが呼ばれ、ダイアログもダウンロードも出ない', async ({ page }) => {
    // 共有が本線なのはスマホだけ（PCは Issue #42・2.11 で
    // 最初からダウンロードに変更）。このテストはスマホ幅で固定する
    await page.addInitScript(() => {
      window.__shareCalls = 0;
      Object.defineProperty(window.navigator, 'canShare', { value: () => true, configurable: true });
      Object.defineProperty(window.navigator, 'share', {
        value: () => { window.__shareCalls++; return Promise.resolve(); },
        configurable: true,
      });
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await page.locator('[data-mode="score"]').click();
    await cell(page, 0, 0).fill('+63.5');
    let downloaded = false;
    page.once('download', () => { downloaded = true; });
    await page.locator('#btn-score-export').click();
    await option(page, 'CSV').click();
    await page.waitForTimeout(600);
    expect(await page.evaluate(() => window.__shareCalls)).toBe(1);
    expect(downloaded).toBe(false);
    await expect(page.locator('#sheet-dialog')).toBeHidden();
  });

  test('CSVの共有に渡すFileのtypeは "text/csv" ちょうど（charsetを付けない）', async ({ page }) => {
    // 実機で CSV 共有が常に「共有できませんでした」に倒れた件の再発防止。
    // File の type に ";charset=utf-8" が付いていると Chrome の canShare が
    // 共有可能な形式と判定しない疑いが強い（モックは "text/csv" で実機成功）。
    // 共有の経路はスマホだけになったため（Issue #42・2.11）、スマホ幅で固定
    await page.addInitScript(() => {
      window.__sharedFileType = null;
      window.__sharedFileName = null;
      Object.defineProperty(window.navigator, 'canShare', {
        value: (data) => {
          if (data && data.files && data.files[0]) {
            window.__sharedFileType = data.files[0].type;
            window.__sharedFileName = data.files[0].name;
          }
          return true;
        },
        configurable: true,
      });
      Object.defineProperty(window.navigator, 'share', { value: () => Promise.resolve(), configurable: true });
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await page.locator('[data-mode="score"]').click();
    await cell(page, 0, 0).fill('+63.5');
    await page.locator('#btn-score-export').click();
    await option(page, 'CSV').click();
    await page.waitForTimeout(600);
    expect(await page.evaluate(() => window.__sharedFileType)).toBe('text/csv');
    expect(await page.evaluate(() => window.__sharedFileName)).toBe('score-sheet.csv');
  });

  test('CSVはPCでは共有できる環境でも共有を試さず、直接ダウンロードする（#42・2.11）', async ({ page }) => {
    // Issue #38 では「PC も共有が本線、失敗時だけ直接ダウンロード」
    // だったが、PC の共有シートは使いづらいとの QA 評価を受け、
    // PC では共有を試さず最初からダウンロードに改めた（Issue #42・2.11）
    await page.addInitScript(() => {
      window.__shareCalls = 0;
      Object.defineProperty(window.navigator, 'canShare', { value: () => true, configurable: true });
      Object.defineProperty(window.navigator, 'share', {
        value: () => { window.__shareCalls++; return Promise.resolve(); },
        configurable: true,
      });
    });
    await page.reload();
    await page.locator('[data-mode="score"]').click();
    await cell(page, 0, 0).fill('+63.5');
    await page.locator('#btn-score-export').click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      option(page, 'CSV').click(),
    ]);
    expect(download.suggestedFilename()).toBe('score-sheet.csv');
    expect(await page.evaluate(() => window.__shareCalls)).toBe(0);
    await expect(page.locator('#sheet-dialog')).toBeHidden();
    await expect(page.locator('#app-toast')).toHaveText('ファイルを保存しました');
  });

  test('CSVは共有できない環境では、PCではダイアログなしで直接ダウンロードされ、中身が表と一致する', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window.navigator, 'share', { value: undefined, configurable: true });
      Object.defineProperty(window.navigator, 'canShare', { value: undefined, configurable: true });
    });
    await page.reload();
    await page.locator('[data-mode="score"]').click();
    await page.locator('#score-name-0').fill('KTN');
    await cell(page, 0, 0).fill('+63.5');
    await cell(page, 0, 1).fill('-39.8');
    await page.locator('#btn-score-export').click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      option(page, 'CSV').click(),
    ]);
    expect(download.suggestedFilename()).toBe('score-sheet.csv');
    await expect(page.locator('#sheet-dialog')).toBeHidden();
    const path = await download.path();
    const text = fs.readFileSync(path, 'utf8').replace(/^\uFEFF/, '');
    const lines = text.split('\r\n');
    expect(lines[0]).toBe(',KTN,プレイヤー2,プレイヤー3,プレイヤー4');
    // 合計・順位は画面と同じくプレイヤー名のすぐ下（Issue #116）
    expect(lines[1]).toBe('合計,+63.5,-39.8,+0.0,+0.0');
    expect(lines[2]).toBe('順位,1位,4位,2位,2位');
    expect(lines[3]).toBe('1局目,+63.5,-39.8,,');
  });

  test('CSVは共有できない環境では、スマホではダイアログが出て、選んだ場合だけダウンロードされる', async ({ page }) => {
    // Issue #38：ダイアログで知らせる挙動はスマホ側に残る（ダウン
    // ロードしたファイルを開けない端末があるため）
    await page.addInitScript(() => {
      Object.defineProperty(window.navigator, 'share', { value: undefined, configurable: true });
      Object.defineProperty(window.navigator, 'canShare', { value: undefined, configurable: true });
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await page.locator('[data-mode="score"]').click();
    await cell(page, 0, 0).fill('+63.5');
    let downloaded = false;
    page.once('download', () => { downloaded = true; });
    await page.locator('#btn-score-export').click();
    await option(page, 'CSV').click();
    await expect(page.locator('#sheet-dialog-title')).toHaveText('CSVを共有できませんでした');
    await page.waitForTimeout(500);
    expect(downloaded).toBe(false);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      option(page, 'ダウンロードする').click(),
    ]);
    expect(download.suggestedFilename()).toBe('score-sheet.csv');
    await expect(page.locator('#app-toast')).toHaveText('ファイルを保存しました');
  });
});

// ==== スコアシート（Issue #17 追加メモ）の仕様 ====
test.describe('スコアシート（#17 追加メモ）', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(APP_URL);
    await page.locator('[data-mode="score"]').click();
    await expect(page.locator('#panel-score')).toBeVisible();
  });

  const cell = (page, row, player) =>
    page.locator(`.score-cell[data-row="${row}"][data-player="${player}"]`);
  const option = (page, label) =>
    page.locator('.sheet-dialog-options button', { hasText: label });

  test('合計と順位はプレイヤー名の下（表の上部）にあり、tfootは無い', async ({ page }) => {
    await expect(page.locator('.score-sheet-table tfoot')).toHaveCount(0);
    const order = await page.evaluate(() => {
      const rows = document.querySelectorAll('.score-sheet-table thead tr');
      return [...rows].map((tr) => tr.className);
    });
    expect(order).toEqual(['score-head-names', 'score-head-total', 'score-head-rank']);
    await cell(page, 0, 0).fill('+63.5');
    await expect(page.locator('#score-total-0')).toHaveText('+63.5');
  });

  test('初期状態（数値が1つも無い）の順位は全員ハイフン', async ({ page }) => {
    for (let p = 0; p < 4; p++) {
      await expect(page.locator(`#score-rank-${p}`)).toHaveText('―');
      await expect(page.locator(`#score-total-${p}`)).toHaveText('+0.0');
    }
    // 数値が1つ入れば通常の順位に戻る
    await cell(page, 0, 0).fill('10');
    await expect(page.locator('#score-rank-0')).toHaveText('1位');
    await expect(page.locator('#score-rank-1')).toHaveText('2位');
    // 全部消すとまたハイフンに戻る
    await cell(page, 0, 0).fill('');
    await expect(page.locator('#score-rank-0')).toHaveText('―');
  });

  test('各対局の1位セルがハイライトされる（同点1位は全員）', async ({ page }) => {
    await cell(page, 0, 0).fill('10');
    await cell(page, 0, 1).fill('20');
    await cell(page, 0, 2).fill('-5');
    await cell(page, 0, 3).fill('0');
    const rowTds = page.locator('#score-rows tr').nth(0).locator('td');
    await expect(rowTds.nth(1)).toHaveClass(/score-first/);
    await expect(rowTds.nth(0)).not.toHaveClass(/score-first/);
    await expect(rowTds.nth(2)).not.toHaveClass(/score-first/);
    await expect(rowTds.nth(3)).not.toHaveClass(/score-first/);
    // 2局目は同点1位が2人とも光る
    await cell(page, 1, 0).fill('30');
    await cell(page, 1, 2).fill('30');
    await cell(page, 1, 1).fill('5');
    const row2Tds = page.locator('#score-rows tr').nth(1).locator('td');
    await expect(row2Tds.nth(0)).toHaveClass(/score-first/);
    await expect(row2Tds.nth(2)).toHaveClass(/score-first/);
    await expect(row2Tds.nth(1)).not.toHaveClass(/score-first/);
  });

  test('総合1位の合計と順位がハイライトされる', async ({ page }) => {
    await cell(page, 0, 0).fill('10');
    await cell(page, 0, 1).fill('40');
    await cell(page, 1, 1).fill('5');
    await expect(page.locator('#score-total-1')).toHaveClass(/score-first/);
    await expect(page.locator('#score-rank-1')).toHaveClass(/score-first/);
    await expect(page.locator('#score-total-0')).not.toHaveClass(/score-first/);
    await expect(page.locator('#score-rank-0')).not.toHaveClass(/score-first/);
  });

  test('行削除でその行が消え、行番号が振り直されて合計も追随する', async ({ page }) => {
    await cell(page, 0, 0).fill('10');
    await cell(page, 1, 0).fill('20');
    await cell(page, 2, 0).fill('30');
    await expect(page.locator('#score-total-0')).toHaveText('+60.0');
    // 2局目（真ん中）を削除する
    await page.locator('#score-rows tr').nth(1).locator('.score-row-del').click();
    // スコアが入っている行は確認ダイアログが出る（Issue #117・A-5）
    await expect(page.locator('#sheet-dialog-title')).toHaveText('2局目を削除しますか？');
    await option(page, '削除する').click();
    await expect(page.locator('#score-rows tr')).toHaveCount(9);
    await expect(page.locator('#score-rows tr').nth(1).locator('.score-row-label')).toHaveText('2局目');
    // 表示は小数第1位の形にそろう（Issue #42・2.8）
    await expect(cell(page, 1, 0)).toHaveValue('30.0');
    await expect(page.locator('#score-total-0')).toHaveText('+40.0');
  });

  test('行は最低1行までしか削除できず、最後の1行は削除ボタンが無効', async ({ page }) => {
    await page.evaluate(() => {
      for (let i = 0; i < 20; i++) {
        const del = document.querySelector('#score-rows tr .score-row-del:not(:disabled)');
        if (!del) break;
        del.click();
      }
    });
    await expect(page.locator('#score-rows tr')).toHaveCount(1);
    await expect(page.locator('#score-rows tr .score-row-del')).toBeDisabled();
  });

  test('行削除で減った行数も、シートClear「初期状態に戻す」で10行に戻る', async ({ page }) => {
    await page.locator('#score-rows tr').nth(0).locator('.score-row-del').click();
    await page.locator('#score-rows tr').nth(0).locator('.score-row-del').click();
    await expect(page.locator('#score-rows tr')).toHaveCount(8);
    await page.locator('#btn-score-clear').click();
    await option(page, '初期状態に戻す').click();
    await option(page, '削除する').click();
    await expect(page.locator('#score-rows tr')).toHaveCount(10);
  });

  test('見出し3行（名前・合計・順位）はスクロールしても固定され、継ぎ目がそろう', async ({ page }) => {
    // 行を増やしてシート内スクロールが発生する状態にする
    await page.evaluate(() => {
      const btn = document.getElementById('btn-score-add-row');
      for (let i = 0; i < 15; i++) btn.click();
      const area = document.querySelector('.score-area');
      area.scrollTop = 300;
    });
    await page.waitForTimeout(100);
    const m = await page.evaluate(() => {
      const area = document.querySelector('.score-area');
      const r = (sel) => document.querySelector(sel).getBoundingClientRect();
      const areaRect = area.getBoundingClientRect();
      const names = r('.score-head-names th');
      const total = r('.score-head-total th');
      const rank = r('.score-head-rank th');
      const toolbar = r('.score-toolbar');
      return {
        areaTop: areaRect.top,
        toolbarTop: toolbar.top, toolbarBottom: toolbar.bottom,
        namesTop: names.top, namesBottom: names.bottom,
        totalTop: total.top, totalBottom: total.bottom,
        rankTop: rank.top,
        scrollTop: area.scrollTop,
      };
    });
    expect(m.scrollTop).toBeGreaterThan(0);
    // ツールバーがスクロール領域の上端に張り付き、その下に名前行が
    // 継ぎ目なく続き、合計・順位が続く（Issue #17 再確認・2件目）
    expect(Math.abs(m.toolbarTop - m.areaTop)).toBeLessThan(2);
    // 継ぎ目は隙間でも重なりでもなく、静止時の積み上げと一致する
    // （潜らせは固定時の寸法変化の原因として Issue #42・2.19 で廃止）
    expect(Math.abs(m.toolbarBottom - m.namesTop)).toBeLessThanOrEqual(0.6);
    expect(Math.abs(m.namesBottom - m.totalTop)).toBeLessThanOrEqual(0.6);
    expect(Math.abs(m.totalBottom - m.rankTop)).toBeLessThanOrEqual(0.6);
    // 見出しの上の帯に、スクロール中の入力セルがのぞいていないこと
    const band = await page.evaluate(() => {
      const area = document.querySelector('.score-area');
      const r = area.getBoundingClientRect();
      const el = document.elementFromPoint(r.left + r.width / 2, r.top + 5);
      return el ? el.className : '';
    });
    expect(band).not.toContain('score-cell');
  });
});

test.describe('スコアシート（#17 ブラッシュアップ・スマホ）', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test.beforeEach(async ({ page }) => {
    await page.goto(APP_URL);
    await page.locator('[data-mode="score"]').click();
    await expect(page.locator('#panel-score')).toBeVisible();
  });

  test('シート表示中はディスプレイが畳まれ、Clrが押せなくなる', async ({ page }) => {
    await page.waitForTimeout(800);
    const box = await page.locator('.result').boundingBox();
    expect(box.height).toBeLessThan(5);
    await expect(page.locator('#btn-clear')).toBeDisabled();
    // 入力モードに戻るとディスプレイが開いて Clr も押せるようになる
    await page.locator('[data-mode="input"]').click();
    await page.waitForTimeout(800);
    const box2 = await page.locator('.result').boundingBox();
    expect(box2.height).toBeGreaterThan(180);
    await expect(page.locator('#btn-clear')).toBeEnabled();
  });

  test('入力中は合計・順位が隠れ、入力を終えると戻る', async ({ page }) => {
    await page.locator('.score-cell[data-row="0"][data-player="0"]').click();
    // フォーカス直後は入力中として隠れる
    const editing = await page.evaluate(() => document.body.classList.contains('sheet-editing'));
    expect(editing).toBe(true);
    await expect(page.locator('.score-head-total')).toBeHidden();
    // フォーカスが外れると戻る
    await page.locator('#btn-score-add-row').click();
    await expect(page.locator('.score-head-total')).toBeVisible();
    await expect(page.locator('.score-head-rank')).toBeVisible();
  });

  test('キーボードが閉じたら（ビューポートが戻ったら）合計・順位が表示に戻る', async ({ page }) => {
    await page.locator('.score-cell[data-row="0"][data-player="0"]').click();
    const editing = await page.evaluate(() => document.body.classList.contains('sheet-editing'));
    expect(editing).toBe(true);
    // キーボードが閉じてビューポートの高さが戻った状態を再現する：
    // visualViewport の resize で再判定され、フォーカスが残っていても
    // 入力モードが解除される（Issue #17 追加メモ10）
    await page.evaluate(() => {
      window.visualViewport.dispatchEvent(new Event('resize'));
    });
    await expect(page.locator('.score-head-total')).toBeVisible();
    const editingAfter = await page.evaluate(() => document.body.classList.contains('sheet-editing'));
    expect(editingAfter).toBe(false);
  });

  test('シート表示中のClrはグレーアウトして見える', async ({ page }) => {
    const clr = page.locator('#btn-clear');
    await expect(clr).toBeDisabled();
    const m = await clr.evaluate((el) => {
      const s = getComputedStyle(el);
      return { bgImg: s.backgroundImage, color: s.color };
    });
    // 実物寄せルック（#57）でも、無効な Clear はオレンジを消して
    // グレーのグラデーションでグレーアウトして見せる
    expect(m.bgImg).toContain('rgb(201, 201, 196)');
    expect(m.bgImg).toContain('rgb(169, 169, 162)');
    expect(m.color).toBe('rgb(95, 95, 88)');
  });

  test('見出し3行はスマホでもスクロール固定され、継ぎ目がそろう', async ({ page }) => {
    await page.evaluate(() => {
      const btn = document.getElementById('btn-score-add-row');
      for (let i = 0; i < 15; i++) btn.click();
      document.querySelector('.score-area').scrollTop = 300;
    });
    await page.waitForTimeout(100);
    const m = await page.evaluate(() => {
      const area = document.querySelector('.score-area');
      const r = (sel) => document.querySelector(sel).getBoundingClientRect();
      const areaRect = area.getBoundingClientRect();
      const names = r('.score-head-names th');
      const total = r('.score-head-total th');
      const rank = r('.score-head-rank th');
      const toolbar = r('.score-toolbar');
      return {
        areaTop: areaRect.top,
        toolbarTop: toolbar.top, toolbarBottom: toolbar.bottom,
        namesTop: names.top, namesBottom: names.bottom,
        totalTop: total.top, totalBottom: total.bottom,
        rankTop: rank.top,
        scrollTop: area.scrollTop,
      };
    });
    expect(m.scrollTop).toBeGreaterThan(0);
    // ツールバーが上端に固定され、その下に見出し3行が続く
    expect(Math.abs(m.toolbarTop - m.areaTop)).toBeLessThan(2);
    // 継ぎ目は静止時の積み上げと一致する（Issue #42・2.19）
    expect(Math.abs(m.toolbarBottom - m.namesTop)).toBeLessThanOrEqual(0.6);
    expect(Math.abs(m.namesBottom - m.totalTop)).toBeLessThanOrEqual(0.6);
    expect(Math.abs(m.totalBottom - m.rankTop)).toBeLessThanOrEqual(0.6);
  });

  test('Exportダイアログの先頭は画像出力（スマホ）', async ({ page }) => {
    await page.locator('#btn-score-export').click();
    const labels = await page.locator('.sheet-dialog-options button').allTextContents();
    expect(labels).toEqual(['画像出力', 'テキスト（サマリ）', 'CSV']);
  });

  test('53行上限のツールチップはボタンの下に出て、カードと画面に収まる', async ({ page }) => {
    await page.evaluate(() => {
      const btn = document.getElementById('btn-score-add-row');
      for (let i = 0; i < 60; i++) btn.click();
    });
    await page.locator('#score-add-wrap').hover();
    await expect(page.locator('#tip-score-max-rows')).toBeVisible();
    const m = await page.evaluate(() => {
      const tip = document.getElementById('tip-score-max-rows').getBoundingClientRect();
      const wrap = document.getElementById('score-add-wrap').getBoundingClientRect();
      const card = document.querySelector('.score-area').getBoundingClientRect();
      return {
        tipTop: tip.top, tipBottom: tip.bottom, tipLeft: tip.left, tipRight: tip.right,
        wrapBottom: wrap.bottom, cardTop: card.top, vw: window.innerWidth,
      };
    });
    // 上に出すとカード上端で見切れるため、ボタンの下に出す
    expect(m.tipTop).toBeGreaterThanOrEqual(m.wrapBottom);
    // カードの上端より上にはみ出していない／画面の左右にも収まる
    expect(m.tipTop).toBeGreaterThanOrEqual(m.cardTop);
    expect(m.tipLeft).toBeGreaterThanOrEqual(0);
    expect(m.tipRight).toBeLessThanOrEqual(m.vw);
  });

  test('キーボード表示中は、浅い行のセルもキーボードから離れた位置にそろう', async ({ page }) => {
    // ビューポートの高さを縮めてキーボード表示中を再現する
    // （アプリ側は visualViewport が 150px 以上縮むとキーボード
    // 表示中と判定する）
    await page.setViewportSize({ width: 390, height: 420 });
    await expect.poll(() => page.evaluate(() => window.visualViewport.height)).toBe(420);
    const measure = async (row) => {
      await page.evaluate(() => { document.querySelector('.score-area').scrollTop = 0; });
      // 入力中に別セルを押すとフォーカスアウトだけになる（#117・A-3）ため、
      // 先にフォーカスを外してから対象セルを押す
      await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
      await page.locator(`.score-cell[data-row="${row}"][data-player="0"]`).click();
      await page.waitForTimeout(900);
      return page.evaluate((r) => {
        const el = document.querySelector(`.score-cell[data-row="${r}"][data-player="0"]`);
        const b = el.getBoundingClientRect();
        return {
          ratio: (b.top + b.bottom) / 2 / window.visualViewport.height,
          scrollTop: document.querySelector('.score-area').scrollTop,
        };
      }, row);
    };
    // 5行目（index 4）：以前はスクロールされず、セル中心が
    // ビューポートの72%あたりまで沈んでキーボードに近かった
    const row5 = await measure(4);
    // 低背圧縮（#92）でスクロールなしでも離れた位置に収まる場合があるため、
    // スクロール量ではなく最終位置だけを見る
    expect(row5.ratio).toBeLessThanOrEqual(0.68);
    // 最終行（index 9）も同じくらいまで持ち上がる（末尾の余白で
    // スクロール量を確保している）
    const row10 = await measure(9);
    expect(row10.ratio).toBeLessThanOrEqual(0.68);
    expect(Math.abs(row5.ratio - row10.ratio)).toBeLessThanOrEqual(0.14); // 低背統合（#92）で浅い行はより上に収まる
  });

  test('入力中でも表下の余白は必要量だけ（固定の大きな余白は残らない）', async ({ page }) => {
    // キーボード表示中を再現（同上の仕組み）
    await page.setViewportSize({ width: 390, height: 500 });
    await expect.poll(() => page.evaluate(() => window.visualViewport.height)).toBe(500);
    await page.evaluate(() => { document.querySelector('.score-area').scrollTop = 0; });
    // 最終行のセルにフォーカスして持ち上げを発動させる
    await page.locator('.score-cell[data-row="9"][data-player="0"]').click();
    await page.waitForTimeout(900);
    const m = await page.evaluate(() => {
      const area = document.querySelector('.score-area');
      const el = document.querySelector('.score-cell[data-row="9"][data-player="0"]');
      const b = el.getBoundingClientRect();
      return {
        ratio: (b.top + b.bottom) / 2 / window.visualViewport.height,
        padPx: parseFloat(getComputedStyle(area).paddingBottom),
        // 余白を使い切っているか（残りのスクロール可能量）
        remaining: area.scrollHeight - area.clientHeight - area.scrollTop,
        vh38: window.innerHeight * 0.38,
      };
    });
    // 持ち上げ自体は効いている（セル中心が62%の線付近まで上がる）
    expect(m.ratio).toBeLessThanOrEqual(0.68);
    // 余白は持ち上げに必要な量ちょうどで、余ってはいない
    // （以前の固定38vhでは、この残量が大きく残り表下の空白になった）
    expect(m.remaining).toBeLessThanOrEqual(3);
    expect(m.padPx).toBeLessThan(m.vh38);
  });

  test('スクロールしてもツールバーが見えたまま使える（スマホ）', async ({ page }) => {
    await page.evaluate(() => {
      const btn = document.getElementById('btn-score-add-row');
      for (let i = 0; i < 15; i++) btn.click();
      document.querySelector('.score-area').scrollTop = 300;
    });
    await page.waitForTimeout(100);
    // ツールバーが上端に固定されて見えている
    await expect(page.locator('#btn-score-add-row')).toBeVisible();
    const m = await page.evaluate(() => {
      const area = document.querySelector('.score-area').getBoundingClientRect();
      const bar = document.querySelector('.score-toolbar').getBoundingClientRect();
      return { diff: Math.abs(bar.top - area.top) };
    });
    expect(m.diff).toBeLessThan(2);
    // そのままの位置でボタンが押せて、行が増える
    await page.locator('#btn-score-add-row').click();
    await expect(page.locator('#score-rows tr')).toHaveCount(26);
  });
});

test.describe('スコアシート（#17・スマホ）', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('スマホでも3モード目で開けて、合計が計算される', async ({ page }) => {
    await page.goto(APP_URL);
    await page.locator('[data-mode="score"]').click();
    await expect(page.locator('#panel-score')).toBeVisible();
    await expect(page.locator('#score-rows tr')).toHaveCount(10);
    await page.locator('.score-cell[data-row="0"][data-player="0"]').fill('-12.5');
    await expect(page.locator('#score-total-0')).toHaveText('-12.5');
    await expect(page.locator('#score-rank-0')).toHaveText('4位');
  });
});

// ==== UI調整メモ4（Issue #42）の仕様 ====
test.describe('UI調整メモ4（#42・PC）', () => {
  const cell = (page, row, player) =>
    page.locator(`.score-cell[data-row="${row}"][data-player="${player}"]`);
  const option = (page, label) =>
    page.locator('.sheet-dialog-options button', { hasText: label });

  test('2.2：カードの枠は固定で、最下部までスクロールしても下端が電卓とそろう', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(APP_URL);
    const m = await page.evaluate(() => {
      const card = document.querySelector('.tables-card');
      card.scrollTop = card.scrollHeight;
      const cardR = card.getBoundingClientRect();
      const calc = document.querySelector('.calculator-card').getBoundingClientRect();
      const area = document.querySelector('.tables-area').getBoundingClientRect();
      return {
        cardTop: cardR.top, cardBottom: cardR.bottom,
        calcBottom: calc.bottom, areaTop: area.top, areaBottom: area.bottom,
        cardScroll: card.scrollTop,
        areaScroll: document.querySelector('.tables-area').scrollTop,
      };
    });
    // スクロール役はカードの内側だけ。枠（カードの上下）は動かない
    expect(m.cardScroll).toBeGreaterThan(0);
    expect(m.areaScroll).toBe(0);
    expect(Math.abs(m.cardTop - m.areaTop)).toBeLessThan(1);
    expect(Math.abs(m.cardBottom - m.areaBottom)).toBeLessThan(1);
    expect(Math.abs(m.cardBottom - m.calcBottom)).toBeLessThan(1);
  });

  test('2.9改訂（#49）：シートの上辺の線は表自身（見出し1行目）が担い、ツールバーは線を持たない', async ({ page }) => {
    await page.goto(APP_URL);
    const m = await page.evaluate(() => ({
      sheetTable: getComputedStyle(document.querySelector('.score-sheet-table')).borderTopWidth,
      sheetHead: getComputedStyle(document.querySelector('.score-head-names th')).borderTopWidth,
      sheetHeadColor: getComputedStyle(document.querySelector('.score-head-names th')).borderTopColor,
      toolbar: getComputedStyle(document.querySelector('.score-toolbar')).borderBottomWidth,
    }));
    expect(m.sheetTable).toBe('0px');
    expect(m.sheetHead).toBe('1px');
    expect(m.sheetHeadColor).toBe('rgb(67, 72, 79)');
    expect(m.toolbar).toBe('0px');
  });

  test('2.17：PCでも早見表の見出し2行が余白の下に固定される', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(APP_URL);
    const m = await page.evaluate(() => {
      const card = document.querySelector('.tables-card');
      card.scrollTop = 300;
      const cardTop = card.getBoundingClientRect().top;
      const tr1 = document.querySelector('#panel-table4 .score-wide .full-table thead tr:first-child th');
      const tr2 = document.querySelector('#panel-table4 .score-wide .full-table thead tr:nth-child(2) th');
      const r1 = tr1.getBoundingClientRect();
      const r2 = tr2.getBoundingClientRect();
      return { gap1: r1.top - cardTop, seam: r2.top - r1.bottom };
    });
    // 1行目は余白（18px＋枠1px）の下に固定され、2行目は隙間も
    // 重なりもなく続く（潜らせは Issue #42・2.19 で廃止）
    expect(m.gap1).toBeGreaterThanOrEqual(17);
    expect(m.gap1).toBeLessThanOrEqual(21);
    expect(Math.abs(m.seam)).toBeLessThanOrEqual(0.6);
  });

  test('2.18：PDF印刷では見出しの固定が解除され、1局目の行に重ならない', async ({ page }) => {
    await page.goto(APP_URL);
    await page.locator('[data-mode="score"]').click();
    await page.emulateMedia({ media: 'print' });
    const m = await page.evaluate(() => {
      document.body.classList.add('printing-sheet');
      const head = document.querySelector('.score-sheet-table thead');
      const firstRow = document.querySelector('#score-rows tr');
      const th = document.querySelector('.score-sheet-table thead th');
      return {
        pos: getComputedStyle(th).position,
        headBottom: head.getBoundingClientRect().bottom,
        rowTop: firstRow.getBoundingClientRect().top,
      };
    });
    expect(m.pos).toBe('static');
    expect(m.rowTop).toBeGreaterThanOrEqual(m.headBottom - 0.5);
  });

  test('2.1：結果確定で、ハイライト行が右パネルの視野に入る', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(APP_URL);
    // 表4の一番下の行（110符）が対象になる組み合わせ
    await select(page, { dealer: false, tsumo: false, fu: 110, han: 2 });
    const m = await page.evaluate(() => {
      const area = document.querySelector('.tables-area');
      const cellEl = area.querySelector('.score-wide .full-table tbody td.is-highlight');
      const areaRect = area.getBoundingClientRect();
      const rowRect = cellEl.closest('tr').getBoundingClientRect();
      const head = area.querySelector('.score-wide .full-table thead');
      return {
        areaTop: areaRect.top, areaBottom: areaRect.bottom,
        rowTop: rowRect.top, rowBottom: rowRect.bottom,
        headBottom: head.getBoundingClientRect().bottom,
      };
    });
    expect(m.rowTop).toBeGreaterThanOrEqual(m.areaTop - 1);
    expect(m.rowBottom).toBeLessThanOrEqual(m.areaBottom + 1);
    // 固定見出し（2.17）の裏に隠れていないこと
    expect(m.rowTop).toBeGreaterThanOrEqual(m.headBottom - 1);
  });

  test('2.13：内訳の共通部は欧文優先フォントで、コロンとスペースが半角幅になる', async ({ page }) => {
    await page.goto(APP_URL);
    await select(page, { dealer: false, tsumo: true, fu: 30, han: 4 });
    const family = await page.evaluate(() =>
      getComputedStyle(document.querySelector('.bd-common')).fontFamily);
    expect(family).toContain('Segoe UI');
  });

  test('2.14：数え役満だけ役名の文字間隔が詰まる', async ({ page }) => {
    await page.goto(APP_URL);
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 13 });
    await expect(page.locator('#hand-name')).toHaveText('数え役満');
    await expect(page.locator('#hand-name')).toHaveClass(/tight/);
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 5 });
    await expect(page.locator('#hand-name')).toHaveText('満貫');
    await expect(page.locator('#hand-name')).not.toHaveClass(/tight/);
  });

  test('2.15改訂（#49）：早見表の線はセル個別の実線に統一され、外枠は表自身が持つ', async ({ page }) => {
    await page.goto(APP_URL);
    const m = await page.evaluate(() => {
      const head = document.querySelector('.full-table thead th');
      const body = document.querySelector('.full-table tbody tr:nth-child(2) td');
      return {
        sheet: getComputedStyle(document.querySelector('.score-sheet-table')).borderCollapse,
        full: getComputedStyle(document.querySelector('.full-table')).borderCollapse,
        headBorder: getComputedStyle(head).borderBottomWidth,
        // バンド行（先頭行）の塗りは透明＝塗らない（#49のレギュレーション）
        headShadow: getComputedStyle(head).boxShadow,
        bodyBorder: getComputedStyle(body).borderBottomWidth,
        splitShadow: getComputedStyle(document.querySelector('.score-split .full-table')).boxShadow,
      };
    });
    expect(m.sheet).toBe('separate');
    expect(m.full).toBe('separate');
    expect(m.headBorder).toBe('1px');
    expect(m.headShadow).toBe('rgba(0, 0, 0, 0) 0px 1px 0px 0px');
    expect(m.bodyBorder).toBe('1px');
    expect(m.splitShadow).toBe('none');
  });

  test('2.19：固定見出しは、固定された瞬間もスクロール中も静止時と同じ寸法を保つ', async ({ page }) => {
    // スコアシート（PC）：見出し3行の合計高が静止時＝固定時で一致する
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(APP_URL);
    await page.locator('[data-mode="score"]').click();
    for (let i = 0; i < 8; i++) await page.getByRole('button', { name: '行追加' }).click();
    const sheet = await page.evaluate(async () => {
      const sleep = (ms) => new Promise(r => setTimeout(r, ms));
      const area = document.querySelector('.score-area');
      const nameTh = document.querySelector('.score-head-names th');
      const rankTd = document.querySelector('.score-head-rank td');
      const span = () => rankTd.getBoundingClientRect().bottom - nameTh.getBoundingClientRect().top;
      area.scrollTop = 0; await sleep(60);
      const rest = span();
      const stuck = [];
      for (const y of [40, 120, 240]) { area.scrollTop = y; await sleep(60); stuck.push(span()); }
      area.scrollTop = 0;
      return { rest, stuck };
    });
    for (const s of sheet.stuck) expect(Math.abs(s - sheet.rest)).toBeLessThanOrEqual(0.6);
    // 早見表（PC）：見出し2行の合計高も同じく一致する
    await page.goto(APP_URL);
    const wide = await page.evaluate(async () => {
      const sleep = (ms) => new Promise(r => setTimeout(r, ms));
      const card = document.querySelector('.tables-card');
      const tr1 = document.querySelector('#panel-table4 .score-wide .full-table thead tr:first-child th');
      const tr2 = document.querySelector('#panel-table4 .score-wide .full-table thead tr:nth-child(2) th');
      const span = () => tr2.getBoundingClientRect().bottom - tr1.getBoundingClientRect().top;
      card.scrollTop = 0; await sleep(60);
      const rest = span();
      const stuck = [];
      for (const y of [60, 300]) { card.scrollTop = y; await sleep(60); stuck.push(span()); }
      card.scrollTop = 0;
      return { rest, stuck };
    });
    for (const s of wide.stuck) expect(Math.abs(s - wide.rest)).toBeLessThanOrEqual(0.6);
  });

  test('2.5：矢印キーでセルを移動でき、EnterとEscで入力を終える', async ({ page }) => {
    await page.goto(APP_URL);
    await page.locator('[data-mode="score"]').click();
    await cell(page, 0, 0).click();
    await page.keyboard.press('ArrowDown');
    await expect(cell(page, 1, 0)).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(cell(page, 1, 1)).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(cell(page, 0, 1)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(cell(page, 0, 1)).not.toBeFocused();
    await cell(page, 2, 2).click();
    await page.keyboard.press('Escape');
    await expect(cell(page, 2, 2)).not.toBeFocused();
  });

  test('2.8：入力を終えたセルは小数第1位の形にそろう', async ({ page }) => {
    await page.goto(APP_URL);
    await page.locator('[data-mode="score"]').click();
    await cell(page, 0, 0).fill('50');
    await cell(page, 0, 1).click();
    await expect(cell(page, 0, 0)).toHaveValue('50.0');
    await cell(page, 0, 1).fill('-25');
    await cell(page, 0, 2).click();
    await expect(cell(page, 0, 1)).toHaveValue('-25.0');
  });

  test('2.10：PDF印刷ではシートの色をそのまま出す指定になる', async ({ page }) => {
    await page.goto(APP_URL);
    await page.locator('[data-mode="score"]').click();
    await page.emulateMedia({ media: 'print' });
    const v = await page.evaluate(() => {
      document.body.classList.add('printing-sheet');
      const td = document.querySelector('.score-sheet-table tbody td');
      return getComputedStyle(td).printColorAdjust;
    });
    expect(v).toBe('exact');
  });
});

test.describe('UI調整メモ4（#42・スマホ）', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  const option = (page, label) =>
    page.locator('.sheet-dialog-options button', { hasText: label });

  test('2.3：引っ張って更新が止まる（overscroll-behavior）', async ({ page }) => {
    await page.goto(APP_URL);
    const v = await page.evaluate(() => ({
      body: getComputedStyle(document.body).overscrollBehaviorY,
      html: getComputedStyle(document.documentElement).overscrollBehaviorY,
    }));
    expect(v.body).toBe('none');
    expect(v.html).toBe('none');
  });

  test('2.7：スコア入力欄の文字は16px（iOSの自動拡大を防ぐ）', async ({ page }) => {
    await page.goto(APP_URL);
    await page.locator('[data-mode="score"]').click();
    const size = await page.evaluate(() =>
      getComputedStyle(document.querySelector('.score-cell')).fontSize);
    expect(size).toBe('16px');
  });

  test('2.12：早見表はカード全体が残り、内側だけスクロールする', async ({ page }) => {
    await page.goto(APP_URL);
    await page.locator('[data-mode="table"]').click();
    const before = await page.evaluate(() =>
      document.querySelector('.tables-card').getBoundingClientRect().top);
    const after = await page.evaluate(() => {
      const card = document.querySelector('.tables-card');
      card.scrollTop = 300;
      return {
        top: card.getBoundingClientRect().top,
        cardScroll: card.scrollTop,
        areaScroll: document.querySelector('.tables-area').scrollTop,
      };
    });
    expect(after.cardScroll).toBeGreaterThan(0);
    expect(after.areaScroll).toBe(0);
    expect(Math.abs(after.top - before)).toBeLessThan(1);
  });

  test('2.16：カード上部の余白はスクロールしても残り、余白に表がのぞかない', async ({ page }) => {
    await page.goto(APP_URL);
    await page.locator('[data-mode="table"]').click();
    const m = await page.evaluate(() => {
      const card = document.querySelector('.tables-card');
      card.scrollTop = 400;
      const cardR = card.getBoundingClientRect();
      const head = document.querySelector('#panel-table4 .band-head');
      const el = document.elementFromPoint(
        cardR.left + cardR.width / 2, cardR.top + 9);
      return {
        gap: head.getBoundingClientRect().top - cardR.top,
        stripHit: el ? String(el.className) : '',
      };
    });
    // バンドは余白（18px＋枠1px）の下に固定される
    expect(m.gap).toBeGreaterThanOrEqual(17);
    expect(m.gap).toBeLessThanOrEqual(21);
    // 余白の帯のヒット先はカード自身（＝地色の帯が覆っている）
    expect(m.stripHit).toContain('tables-card');
  });

  test('2.10：画像出力は合計・順位が上部にあり、最大値にハイライト色が付く', async ({ page }) => {
    await page.addInitScript(() => {
      window.__pngFile = null;
      Object.defineProperty(window.navigator, 'canShare', { value: () => true, configurable: true });
      Object.defineProperty(window.navigator, 'share', {
        value: (data) => { window.__pngFile = data.files[0]; return Promise.resolve(); },
        configurable: true,
      });
    });
    await page.goto(APP_URL);
    await page.locator('[data-mode="score"]').click();
    await page.locator('.score-cell[data-row="0"][data-player="0"]').fill('50');
    await page.locator('.score-cell[data-row="0"][data-player="1"]').fill('10');
    await page.locator('#btn-score-export').click();
    await option(page, '画像出力').click();
    await page.waitForFunction(() => window.__pngFile !== null);
    const px = await page.evaluate(async () => {
      const bmp = await createImageBitmap(window.__pngFile);
      const cv = document.createElement('canvas');
      cv.width = bmp.width;
      cv.height = bmp.height;
      const ctx = cv.getContext('2d');
      ctx.drawImage(bmp, 0, 0);
      // 列幅 [64,118,118,118,118]・行高34・2倍描画。行の並びは
      // 0:名前 1:合計 2:順位 3:1局目 … のはず
      const at = (colCenter, rowIdx) => {
        const d = ctx.getImageData(Math.round(colCenter * 2), Math.round((34 * rowIdx + 17) * 2), 1, 1).data;
        return [d[0], d[1], d[2]];
      };
      // 文字はセルの中央に描かれるため、色の確認は左端寄りで取る
      return {
        headRow1: at(8, 3),    // 1局目の行見出し（緑のはず）
        labelRow1: at(8, 1),   // 合計のラベル（緑ではなく地色のはず）
        maxCell: at(70, 3),    // 1局目・プレイヤー1（最大値→ハイライト色）
        plainCell: at(188, 3), // 1局目・プレイヤー2（通常の白）
        totalTop: at(70, 1),   // 合計・プレイヤー1（総合1位→ハイライト色）
        rankTop: at(70, 2),    // 順位・プレイヤー1（総合1位→ハイライト色）
        totalOther: at(188, 1), // 合計・プレイヤー2（地色のまま）
      };
    });
    expect(px.headRow1).toEqual([221, 225, 229]);  // --head-deep（カラー：白）
    expect(px.labelRow1).toEqual([250, 246, 234]);  // --surface-2（実物寄せの紙色）
    expect(px.maxCell).toEqual([255, 240, 179]);    // --highlight-soft
    expect(px.plainCell).toEqual([255, 255, 255]);
    expect(px.totalTop).toEqual([255, 240, 179]);   // --highlight-soft
    expect(px.rankTop).toEqual([255, 240, 179]);    // --highlight-soft
    expect(px.totalOther).toEqual([250, 246, 234]); // --surface-2（実物寄せの紙色）
  });
});

// ==== 表の根幹設計（Issue #49）のレギュレーション ====
// 設計の正は docs の表レギュレーション（spec-000 §6）と
// files/table-regulation-2026-12-07.md。ここでは仕組みとして
// 符号化できる条項を computed style と描画ピクセルで守る。
// 知覚の最終判定は実機の目視（条項8）が正であり、これはその補助。
test.describe('表レギュレーション（#49）', () => {
  const FRAME = 'rgb(67, 72, 79)';       // --frame（カラー：白） #43484f
  const LINE = 'rgb(204, 209, 215)';    // --line（カラー：白） #ccd1d7
  const HEAD = 'rgb(238, 240, 242)';    // --head（カラー：白） #eef0f2
  const HEAD_DEEP = 'rgb(221, 225, 229)'; // --head-deep（カラー：白） #dde1e5
  const SURFACE = 'rgb(248, 244, 231)';  // --surface（実物寄せの紙色） #f8f4e7
  const SURFACE2 = 'rgb(250, 246, 234)'; // --surface-2（実物寄せの紙色） #faf6ea
  const NO_SEAL = 'rgba(0, 0, 0, 0) 0px 1px 0px 0px';

  test('作法と外枠の持ち主（広い早見表A・B／スコアシート）', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(APP_URL);
    await page.locator('[data-mode="score"]').click();
    const m = await page.evaluate(() => {
      const cs = (el) => getComputedStyle(el);
      const pick = (t) => ({
        collapse: cs(t).borderCollapse,
        spacing: cs(t).borderSpacing,
        top: cs(t).borderTopWidth,
        leftW: cs(t).borderLeftWidth, leftC: cs(t).borderLeftColor,
        rightW: cs(t).borderRightWidth, rightC: cs(t).borderRightColor,
        bottomW: cs(t).borderBottomWidth, bottomC: cs(t).borderBottomColor,
      });
      const wide4 = document.querySelector('#panel-table4 .score-wide .full-table');
      const wide5 = document.querySelector('#panel-table5 .score-wide .full-table');
      const sheet = document.querySelector('.score-sheet-table');
      // セルは外枠を持たない（先頭行の上辺だけはセルが持つ）
      const bodyCell = wide4.querySelector('tbody td');
      const firstColCell = wide4.querySelector('tbody th');
      const headCell = wide4.querySelector('thead tr:first-child th');
      return {
        wide4: pick(wide4), wide5: pick(wide5), sheet: pick(sheet),
        bodyCellLeft: cs(bodyCell).borderLeftWidth,
        firstColLeft: cs(firstColCell).borderLeftWidth,
        headTopW: cs(headCell).borderTopWidth,
        headTopC: cs(headCell).borderTopColor,
      };
    });
    for (const t of [m.wide4, m.wide5, m.sheet]) {
      expect(t.collapse).toBe('separate');
      expect(t.spacing).toBe('0px');
      expect(t.top).toBe('0px');
      expect([t.leftW, t.leftC]).toEqual(['1px', FRAME]);
      expect([t.rightW, t.rightC]).toEqual(['1px', FRAME]);
      expect([t.bottomW, t.bottomC]).toEqual(['1px', FRAME]);
    }
    expect(m.bodyCellLeft).toBe('0px');
    expect(m.firstColLeft).toBe('0px');
    expect(m.headTopW).toBe('1px');
    expect(m.headTopC).toBe(FRAME);
  });

  test('線の色の役割と見出しの地色（広い表）', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(APP_URL);
    const m = await page.evaluate(() => {
      const cs = (el) => getComputedStyle(el);
      const t4 = document.querySelector('#panel-table4 .score-wide .full-table');
      const band = t4.querySelector('thead tr:first-child th.side-head');
      const fuHead = t4.querySelector('thead th.fu-head');
      const han = t4.querySelector('thead tr:nth-child(2) th.han-head');
      const body = t4.querySelector('tbody td');
      const fuCell = t4.querySelector('tbody th.fu-cell');
      return {
        bandBottom: cs(band).borderBottomColor, bandBg: cs(band).backgroundColor,
        fuHeadBottom: cs(fuHead).borderBottomColor, fuHeadBg: cs(fuHead).backgroundColor,
        hanBottom: cs(han).borderBottomColor, hanBg: cs(han).backgroundColor,
        bodyBottom: cs(body).borderBottomColor,
        fuCellBg: cs(fuCell).backgroundColor,
      };
    });
    // 地色が変わる境目（バンド下辺）は枠色。見出し最終行の
    // 下辺はセル自身の地色で描き（見出し側に溶かす）、
    // 見出しブロック下端の枠色線は下のシールが担う
    // （下辺も枠色だとシールと重なって2pxに見えた）
    expect(m.bandBottom).toBe(FRAME);
    expect(m.fuHeadBottom).toBe(HEAD_DEEP);
    expect(m.hanBottom).toBe(SURFACE2);
    // 同じ地色同士の区切りは薄線
    expect(m.bodyBottom).toBe(LINE);
    // 見出しの地色は薄い緑
    expect(m.bandBg).toBe(HEAD);
    expect(m.fuHeadBg).toBe(HEAD_DEEP);
    expect(m.fuCellBg).toBe(HEAD_DEEP);
    expect(m.hanBg).toBe(SURFACE2);
  });

  test('線の色の役割（スコアシート：順位行の下辺は地色、線はシールが担う）', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(APP_URL);
    await page.locator('[data-mode="score"]').click();
    const m = await page.evaluate(() => {
      const cs = (el) => getComputedStyle(el);
      const total = document.querySelector('.score-head-total th');
      const rank = document.querySelector('.score-head-rank th');
      const rankCell = document.querySelector('.score-head-rank td');
      const rowHead = document.querySelector('.score-row-head');
      return {
        totalBottom: cs(total).borderBottomColor,
        rankBottom: cs(rank).borderBottomColor,
        rankCellBottom: cs(rankCell).borderBottomColor,
        rowHeadBg: cs(rowHead).backgroundColor,
      };
    });
    expect(m.totalBottom).toBe(LINE);
    // 順位行の下辺は地色で描いて見出し側に溶かし、見出し
    // ブロック下端の枠色線は下のシールが担う（早見表と同じ
    // 機構。下辺も枠色だとシールと重なって2pxに見えた）
    expect(m.rankBottom).toBe(SURFACE2);
    expect(m.rankCellBottom).toBe(SURFACE2);
    expect(m.rowHeadBg).toBe(HEAD_DEEP);
  });

  test('塗りシールは見出し最終行だけ（早見表は薄線色・シートは枠色）', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(APP_URL);
    await page.locator('[data-mode="score"]').click();
    const m = await page.evaluate(() => {
      const cs = (el) => getComputedStyle(el).boxShadow;
      const t4 = document.querySelector('#panel-table4 .score-wide .full-table');
      return {
        band: cs(t4.querySelector('thead tr:first-child th.side-head')),
        fuHead: cs(t4.querySelector('thead th.fu-head')),
        han: cs(t4.querySelector('thead tr:nth-child(2) th.han-head')),
        names: cs(document.querySelector('.score-head-names th')),
        total: cs(document.querySelector('.score-head-total th')),
        rankLabel: cs(document.querySelector('.score-head-rank th')),
        rankCell: cs(document.querySelector('.score-head-rank td')),
        toolbar: getComputedStyle(document.querySelector('.score-toolbar')).boxShadow,
      };
    });
    // 固定要素同士の境目には塗らない
    expect(m.band).toBe(NO_SEAL);
    expect(m.names).toBe(NO_SEAL);
    expect(m.total).toBe(NO_SEAL);
    expect(m.toolbar).toBe('none');
    // 見出し最終行だけが塗る。色は、早見表では表の中の線と
    // 同じ色（--line。2026-12-08 追加フィードバック第2弾で
    // 枠色から変更。KTN決定）、スコアシートでは枠色のまま
    // （罫線の延長。下を通る行の色に依存しない）
    expect(m.han).toBe(`${LINE} 0px 1px 0px 0px`);
    expect(m.fuHead).toBe(`${LINE} 0px 1px 0px 0px`);
    expect(m.rankCell).toBe(`${FRAME} 0px 1px 0px 0px`);
    expect(m.rankLabel).toBe(`${FRAME} 0px 1px 0px 0px`);
  });

  test('分割表：バンドは thead の1行目で、地色と塗りが規則どおり', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(APP_URL);
    await page.locator('[data-mode="table"]').click();
    const m = await page.evaluate(() => {
      const cs = (el) => getComputedStyle(el);
      const tables = [...document.querySelectorAll('.score-split .full-table')];
      return {
        oldHeads: document.querySelectorAll('.split-head').length,
        bands: tables.map((t) => {
          const band = t.querySelector('thead tr:first-child th');
          const han = t.querySelector('thead tr:nth-child(2) th.han-head');
          const fuHead = t.querySelector('thead tr:nth-child(2) th.fu-head');
          return {
            text: band.textContent.trim(),
            isBand: band.classList.contains('band-head'),
            colspan: band.colSpan,
            cols: t.querySelectorAll('colgroup col').length || t.tHead.rows[1].cells.length,
            bg: cs(band).backgroundColor,
            bottom: cs(band).borderBottomColor,
            seal: cs(band).boxShadow,
            hanSeal: cs(han).boxShadow,
            fuSeal: cs(fuHead).boxShadow,
            hanBottom: cs(han).borderBottomColor,
            fuBottom: cs(fuHead).borderBottomColor,
          };
        }),
      };
    });
    expect(m.oldHeads).toBe(0);
    expect(m.bands).toHaveLength(4);
    for (const b of m.bands) {
      expect(['親', '子']).toContain(b.text);
      expect(b.isBand).toBe(true);
      expect(b.colspan).toBe(b.cols);
      expect(b.bg).toBe(HEAD);
      expect(b.bottom).toBe(FRAME);
      expect(b.seal).toBe(NO_SEAL);
      expect(b.hanSeal).toBe(`${LINE} 0px 1px 0px 0px`);
      expect(b.fuSeal).toBe(`${LINE} 0px 1px 0px 0px`);
      // 見出し最終行の下辺は地色（線はシールが担う。広い表と同じ）
      expect(b.hanBottom).toBe(SURFACE2);
      expect(b.fuBottom).toBe(HEAD_DEEP);
    }
  });

  // 描画ピクセルの検査（条項8の補助）：DSF は 1 に固定する
  test.use({ deviceScaleFactor: 1 });

  test('画素：スクロール中も左枠の縦線に欠けが無い（広い表）', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(APP_URL);
    const geo = await page.evaluate(() => {
      const card = document.querySelector('.tables-card');
      card.scrollTop = 350;
      const cardR = card.getBoundingClientRect();
      const t = document.querySelector('#panel-table4 .score-wide .full-table');
      const tr = t.getBoundingClientRect();
      return { x: tr.left, y: cardR.top + 19, w: 24, h: 320 };
    });
    const shot = await page.screenshot({
      clip: { x: Math.floor(geo.x) - 2, y: Math.floor(geo.y), width: geo.w, height: geo.h },
    });
    const paleRows = await page.evaluate(async (b64) => {
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = 'data:image/png;base64,' + b64; });
      const cv = document.createElement('canvas');
      cv.width = img.width; cv.height = img.height;
      const ctx = cv.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
      const lum = (x, y) => {
        const i = (y * cv.width + x) * 4;
        return 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      };
      // 左枠の列（切り抜き内の x=1〜3）で、各行の最小輝度を取る。
      // 枠色はほぼ黒なので、線が続く行は必ず暗い画素がある
      let pale = 0;
      for (let y = 0; y < cv.height; y++) {
        let min = 255;
        for (let x = 1; x <= 3; x++) min = Math.min(min, lum(x, y));
        if (min > 100) pale++;
      }
      return pale;
    }, shot.toString('base64'));
    expect(paleRows).toBe(0);
  });

  test('画素：順位行と本体の継ぎ目に白い線が無い（スコアシート）', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(APP_URL);
    await page.locator('[data-mode="score"]').click();
    for (let i = 0; i < 8; i++) await page.getByRole('button', { name: '行追加' }).click();
    const geo = await page.evaluate(() => {
      const area = document.querySelector('.score-area');
      area.scrollTop = 200;
      const rank = document.querySelector('.score-head-rank th').getBoundingClientRect();
      const head = document.querySelector('#score-rows .score-row-head').getBoundingClientRect();
      return {
        x: head.left + 4, y: rank.bottom - 2, w: Math.min(40, head.width - 8), h: 9,
        rankBottom: rank.bottom, headLeft: head.left,
      };
    });
    const shot = await page.screenshot({
      clip: { x: Math.floor(geo.x), y: Math.floor(geo.y), width: Math.floor(geo.w), height: geo.h },
    });
    const analysis = await page.evaluate(async (b64) => {
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = 'data:image/png;base64,' + b64; });
      const cv = document.createElement('canvas');
      cv.width = img.width; cv.height = img.height;
      const ctx = cv.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
      // 行ごとの「ほぼ全面が純白か」と、下3行（シールより下の
      // 本体）の平均色を取る
      let maxWhite = 0;
      for (let y = 0; y < cv.height; y++) {
        let white = 0;
        for (let x = 0; x < cv.width; x++) {
          const i = (y * cv.width + x) * 4;
          if (d[i] >= 253 && d[i + 1] >= 253 && d[i + 2] >= 253) white++;
        }
        maxWhite = Math.max(maxWhite, white / cv.width);
      }
      let r = 0, g = 0, b = 0, n = 0;
      for (let y = cv.height - 3; y < cv.height; y++) {
        for (let x = 0; x < cv.width; x++) {
          const i = (y * cv.width + x) * 4;
          r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
        }
      }
      return { maxWhite, avg: [Math.round(r / n), Math.round(g / n), Math.round(b / n)] };
    }, shot.toString('base64'));
    // 継ぎ目に白い隙間や白線が無いこと（順位行の下辺は地色
    // （淡色）で描き、枠色の線はその下のシール1pxが担う。
    // 黒線の直下も白にはならない。2026-12-08 改定で前提更新）
    expect(analysis.maxWhite).toBeLessThan(0.9);
    // シールより下は行見出しの地色（221,225,229）付近のはず
    expect(Math.abs(analysis.avg[0] - 221)).toBeLessThanOrEqual(25);
    expect(Math.abs(analysis.avg[1] - 225)).toBeLessThanOrEqual(25);
    expect(Math.abs(analysis.avg[2] - 229)).toBeLessThanOrEqual(25);
  });

  // 実機QA項目2（2026-12-08）：早見表をスクロールして黄色い
  // ハイライト行が固定見出しの下に潜ると、黒い下端線の下に
  // 白い1px線が浮いた。原因は継ぎ目の塗り（シール）の色が
  // 「真下のセルの地色」前提で白だったこと。シールをいったん
  // 枠色に統一し、その後、見出し最終行の下辺は地色に溶かし
  // て線はシールだけが担う形に改めた（線は常に1px）。さらに
  // 追加フィードバック第2弾で、早見表のシールの色は表の中の
  // 線と同じ色（--line）になった（KTN決定）。このテストは、
  // 薄線と黄色の間に白い帯が無いことと、金帯の直上に薄線が
  // あることを守る。太さ自体は DSF=2 のフェンスで守る。
  // 短いビューポートでカードのスクロール量を確保する
  // （親の実機確認と同じ条件）
  test('画素：黄色い行が見出しの下に潜っても薄線の下に白い帯が無い（分割表）', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 520 });
    await page.goto(APP_URL);
    await select(page, { dealer: false, tsumo: true, fu: 30, han: 4 });
    await page.locator('[data-mode="table"]').click();
    await page.waitForTimeout(200);
    const geo = await page.evaluate(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const card = document.querySelector('.tables-card');
      const t = [...document.querySelectorAll('#panel-table4 .score-split .full-table')]
        .find((x) => x.querySelector('.band-head').textContent.trim() === '子');
      const hl = t.querySelector('tbody td.is-highlight');
      const row = hl.closest('tr');
      // 切り抜きの列は、見出し側に金帯が被らないガイド行の
      // セル（guide-h）に取る。該当セルの列は見出しの金帯が
      // 薄線を覆い、薄線の前提確認ができないため
      const gh = row.querySelector('td.guide-h');
      // 幾何はセルの rect で取る（sticky な見出しの tr の rect
      // は、スクロール位置を反映しないことがあるため）
      const headCell = t.tHead.rows[t.tHead.rows.length - 1].children[1];
      // アプリの自動スクロール（スムーズ）が落ち着くのを待つ
      let prev = -1;
      for (let i = 0; i < 15 && card.scrollTop !== prev; i++) {
        prev = card.scrollTop;
        await sleep(150);
      }
      // 黄色い行の上辺を、固定見出しの下端の1px下（シールの
      // 位置）に合わせる。自動スクロールでほぼ合っている
      // はずだが、ずれていればセル rect 基準で寄せる
      for (let i = 0; i < 3; i++) {
        const delta = gh.getBoundingClientRect().top
          - (headCell.getBoundingClientRect().bottom + 1);
        if (Math.abs(delta) < 0.6) break;
        card.scrollTop += delta;
        await sleep(80);
      }
      const headBottom = headCell.getBoundingClientRect().bottom;
      const cellR = gh.getBoundingClientRect();
      return {
        x: cellR.left + cellR.width / 2,
        yTop: headBottom - 3,
        yBottom: headBottom + 14,
      };
    });
    const shot = await page.screenshot({
      clip: {
        x: Math.floor(geo.x) - 20, y: Math.floor(geo.yTop),
        width: 40, height: Math.ceil(geo.yBottom - geo.yTop),
      },
    });
    const rows = await page.evaluate(async (b64) => {
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = 'data:image/png;base64,' + b64; });
      const cv = document.createElement('canvas');
      cv.width = img.width; cv.height = img.height;
      const ctx = cv.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
      const out = [];
      for (let y = 0; y < cv.height; y++) {
        let white = 0, dark = 0, gold = 0, line = 0, n = 0;
        for (let x = 0; x < cv.width; x++) {
          const i = (y * cv.width + x) * 4;
          const r = d[i], g = d[i + 1], b = d[i + 2];
          if (r >= 253 && g >= 253 && b >= 253) white++;
          if (Math.abs(r - 67) <= 16 && Math.abs(g - 72) <= 16 && Math.abs(b - 79) <= 16) dark++;
          if (r >= 150 && r <= 215 && g >= 100 && g <= 165 && b < 80) gold++;
          if (Math.abs(r - 204) <= 16 && Math.abs(g - 209) <= 16 && Math.abs(b - 215) <= 16) line++;
          n++;
        }
        out.push({ white: white / n, dark: dark / n, gold: gold / n, line: line / n });
      }
      return out;
    }, shot.toString('base64'));
    // 前提の確認：切り抜きの中にガイド線の金帯が実際に
    // 写っていて、その直上（2行以内）に薄線（シール）が
    // あること（幾何が外れたら空振りで通さない）
    const goldIdx = rows.findIndex((r) => r.gold >= 0.5);
    expect(goldIdx).toBeGreaterThanOrEqual(0);
    const lineNear = rows.slice(Math.max(0, goldIdx - 2), goldIdx).some((r) => r.line >= 0.5);
    expect(lineNear).toBe(true);
    // 薄線と金帯の間にある行が白い帯になっていないこと。
    // 旧仕様の白シールは、ここに全面純白の行を作っていた。
    // セルの内側の白は対象外
    for (let i = 0; i < goldIdx; i++) {
      expect(rows[i].white).toBeLessThan(0.9);
    }
  });

  // ==== 見出し下端の線の太さ（#49 項目2の続き） ====
  // 枠色シール（PR #53）で白線は消えたが、見出しの下辺（枠色
  // 1px）の真下に枠色のシールが重なり、黒線が合計2pxに見えた
  // （実機QA）。見出し最終行の下辺を地色に溶かし、線はシール
  // だけが担う形にしたので、線は静止時もスクロール中も
  // 常に1 CSS px でなければならない。その後、追加フィード
  // バック第2弾で早見表のシールは薄線色（--line）に変わった
  // （シートのシールは枠色のまま）。DSF=2 で画素の縦ランを
  // 数えて守る（1 CSS px = 2 device px）
  test.describe('画素(DSF2)：見出し下端の線は常に1px（早見表は薄線・シートは枠色）', () => {
    test.use({ deviceScaleFactor: 2 });

    // スクショを行ごとに走査し、枠色・薄線色・金・純白・
    // 淡い金（1位ハイライト）の割合を返す
    const analyseRows = async (page, shot) => page.evaluate(async (b64) => {
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = 'data:image/png;base64,' + b64; });
      const cv = document.createElement('canvas');
      cv.width = img.width; cv.height = img.height;
      const ctx = cv.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
      const out = [];
      for (let y = 0; y < cv.height; y++) {
        let dark = 0, white = 0, soft = 0, line = 0, gold = 0, n = 0;
        for (let x = 0; x < cv.width; x++) {
          const i = (y * cv.width + x) * 4;
          const r = d[i], g = d[i + 1], b = d[i + 2];
          if (Math.abs(r - 67) <= 16 && Math.abs(g - 72) <= 16 && Math.abs(b - 79) <= 16) dark++;
          if (r >= 253 && g >= 253 && b >= 253) white++;
          if (r >= 250 && g >= 235 && g < 248 && b >= 165 && b < 195) soft++;
          if (Math.abs(r - 204) <= 16 && Math.abs(g - 209) <= 16 && Math.abs(b - 215) <= 16) line++;
          if (Math.abs(r - 184) <= 30 && Math.abs(g - 134) <= 30 && b <= 80) gold++;
          n++;
        }
        out.push({ dark: dark / n, white: white / n, soft: soft / n, line: line / n, gold: gold / n });
      }
      return { h: cv.height, rows: out };
    }, shot.toString('base64'));

    // 枠色の行（割合0.5以上）のランがちょうど1つだけあり、
    // 長さが2 device px（= 1 CSS px）であること。ランの
    // 先頭行を返す
    const singleDarkRun2 = (rows) => {
      const idx = rows.map((r, i) => (r.dark >= 0.5 ? i : -1)).filter((i) => i >= 0);
      expect(idx).toHaveLength(2);
      expect(idx[1]).toBe(idx[0] + 1);
      return idx[0];
    };

    // 薄線色の行について同じ確認をする（早見表のシール）
    const singleLineRun2 = (rows) => {
      const idx = rows.map((r, i) => (r.line >= 0.5 ? i : -1)).filter((i) => i >= 0);
      expect(idx).toHaveLength(2);
      expect(idx[1]).toBe(idx[0] + 1);
      return idx[0];
    };

    test('静止時：早見表（翻・符の列）の薄線とスコアシート順位行の黒線は1px', async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(APP_URL);
      // 早見表（広い表）：翻見出しの列と符見出しの列。下端の
      // 線はシール（薄線色）が担う
      for (const sel of ['thead tr:nth-child(2) th.han-head', 'thead th.fu-head']) {
        const geo = await page.evaluate((s) => {
          const t = document.querySelector('#panel-table4 .score-wide .full-table');
          const r = t.querySelector(s).getBoundingClientRect();
          return {
            x: Math.floor(r.left + r.width * 0.2), y: Math.floor(r.bottom) - 5,
            w: Math.floor(r.width * 0.6), h: 11,
          };
        }, sel);
        const shot = await page.screenshot({ clip: { x: geo.x, y: geo.y, width: geo.w, height: geo.h } });
        const res = await analyseRows(page, shot);
        expect(res.h).toBe(geo.h * 2); // DSF=2 で撮れていること
        const line = singleLineRun2(res.rows);
        // 線より上（見出しの地色の領域）に白い帯は無い
        for (let i = 0; i < line; i++) expect(res.rows[i].white).toBeLessThan(0.9);
      }
      // スコアシート：順位行の下端（行見出し列の上）
      await page.locator('[data-mode="score"]').click();
      const geo = await page.evaluate(() => {
        const rank = document.querySelector('.score-head-rank th').getBoundingClientRect();
        const head = document.querySelector('#score-rows .score-row-head').getBoundingClientRect();
        return {
          x: Math.floor(head.left + 4), y: Math.floor(rank.bottom) - 5,
          w: Math.floor(Math.min(40, head.width - 8)), h: 11,
        };
      });
      const shot = await page.screenshot({ clip: { x: geo.x, y: geo.y, width: geo.w, height: geo.h } });
      const res = await analyseRows(page, shot);
      expect(res.h).toBe(geo.h * 2);
      const dark = singleDarkRun2(res.rows);
      for (let i = 0; i < dark; i++) expect(res.rows[i].white).toBeLessThan(0.9);
    });

    test('スクロール時：黄色い行（分割表）と1位ハイライト行（シート）が潜っても線は1pxで白帯が無い', async ({ page }) => {
      // --- 早見表（分割表）：黄色いハイライト行が見出し直下 ---
      await page.setViewportSize({ width: 390, height: 520 });
      await page.goto(APP_URL);
      await select(page, { dealer: false, tsumo: true, fu: 30, han: 4 });
      await page.locator('[data-mode="table"]').click();
      await page.waitForTimeout(200);
      const splitGeo = await page.evaluate(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const card = document.querySelector('.tables-card');
        const t = [...document.querySelectorAll('#panel-table4 .score-split .full-table')]
          .find((x) => x.querySelector('.band-head').textContent.trim() === '子');
        const hl = t.querySelector('tbody td.is-highlight');
        const gh = hl.closest('tr').querySelector('td.guide-h');
        const headCell = t.tHead.rows[t.tHead.rows.length - 1].children[1];
        // アプリの自動スクロール（スムーズ）が落ち着くのを待つ
        let prev = -1;
        for (let i = 0; i < 15 && card.scrollTop !== prev; i++) {
          prev = card.scrollTop;
          await sleep(150);
        }
        // ハイライト行の上辺を、固定見出しの下端の1px下
        // （シールの位置）に合わせる
        for (let i = 0; i < 3; i++) {
          const delta = gh.getBoundingClientRect().top
            - (headCell.getBoundingClientRect().bottom + 1);
          if (Math.abs(delta) < 0.6) break;
          card.scrollTop += delta;
          await sleep(80);
        }
        const hb = headCell.getBoundingClientRect().bottom;
        const cr = gh.getBoundingClientRect();
        return {
          x: Math.floor(cr.left + cr.width * 0.2), y: Math.floor(hb) - 5,
          w: Math.floor(cr.width * 0.6), h: 15,
        };
      });
      const splitShot = await page.screenshot({ clip: { x: splitGeo.x, y: splitGeo.y, width: splitGeo.w, height: splitGeo.h } });
      const splitRes = await analyseRows(page, splitShot);
      expect(splitRes.h).toBe(splitGeo.h * 2);
      const sLine = singleLineRun2(splitRes.rows);
      // 線より上（見出しの地色）に白い帯は無い
      for (let i = 0; i < sLine; i++) expect(splitRes.rows[i].white).toBeLessThan(0.9);
      // 線の直下はガイド線の金帯（白い帯ではない）
      expect(splitRes.rows[sLine + 2].white).toBeLessThan(0.9);
      expect(splitRes.rows[sLine + 2].gold).toBeGreaterThanOrEqual(0.5);

      // --- スコアシート：1位ハイライト行が見出し直下 ---
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.locator('[data-mode="score"]').click();
      for (let i = 0; i < 8; i++) await page.getByRole('button', { name: '行追加' }).click();
      // 対象は浅い行にする：シートのスクロール量には上限があり、
      // 深い行は見出しの直下まで持ち上がらないため
      await page.locator('.score-cell[data-row="3"][data-player="0"]').fill('10');
      await page.locator('.score-cell[data-row="3"][data-player="1"]').fill('-5');
      await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
      const sheetGeo = await page.evaluate(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const area = document.querySelector('.score-area');
        const rankTh = document.querySelector('.score-head-rank th');
        const cell = document.querySelector('.score-cell[data-row="3"][data-player="0"]').closest('td');
        // 対象行の上辺を、固定見出しの下端の1px下に合わせる
        for (let i = 0; i < 4; i++) {
          const delta = cell.getBoundingClientRect().top
            - (rankTh.getBoundingClientRect().bottom + 1);
          if (Math.abs(delta) < 0.6) break;
          area.scrollTop += delta;
          await sleep(80);
        }
        const rb = rankTh.getBoundingClientRect().bottom;
        const cr = cell.getBoundingClientRect();
        return {
          clip: {
            x: Math.floor(cr.left + cr.width * 0.2), y: Math.floor(rb) - 5,
            w: Math.floor(cr.width * 0.6), h: 13,
          },
          isFirst: cell.classList.contains('score-first'),
        };
      });
      // 前提：サンプル列のセルが1位ハイライト中であること
      expect(sheetGeo.isFirst).toBe(true);
      const sheetShot = await page.screenshot({ clip: { x: sheetGeo.clip.x, y: sheetGeo.clip.y, width: sheetGeo.clip.w, height: sheetGeo.clip.h } });
      const sheetRes = await analyseRows(page, sheetShot);
      expect(sheetRes.h).toBe(sheetGeo.clip.h * 2);
      const shDark = singleDarkRun2(sheetRes.rows);
      // 線より上（見出しの地色）に白い帯は無い
      for (let i = 0; i < shDark; i++) expect(sheetRes.rows[i].white).toBeLessThan(0.9);
      // 線の直下は1位ハイライトの淡い金（白い帯ではない）
      expect(sheetRes.rows[shDark + 2].soft).toBeGreaterThanOrEqual(0.5);
    });
  });

  // ==== ハイライトの境目（#49 追加フィードバック第2弾） ====
  // モック9版で KTN 承認済みの形を画素で守る：
  // (a) ハイライト中の翻見出しの下に金の帯は無く、シール
  //     （薄線）が帯と帯の間を通る。黄色い塗りの下に、ほぼ白
  //     の線（地色の下辺）も残らない
  // (b) 翻の列の金の縦帯は、継ぎ目の薄線にぶつ切りされず
  //     見出しから本体まで金でつながる
  // (c) 符セルの該当セル側に金の帯は無く、薄い罫線が残る
  // (d) ハイライト中の翻の上の金の帯は、他の列の上と同じ
  //     4 CSS px（バンド側の帯だけ。二重に重ねない）
  test.describe('画素(DSF2)：ハイライトの境目（#49 第2弾）', () => {
    test.use({ deviceScaleFactor: 2 });

    // 画素分類：G=金（ガイド線・輪郭）、Y=ハイライトの黄色、
    // y=弱いハイライトの淡い金、L=薄線色、S=ほぼ白
    // （--surface-2 や白）、.=その他
    const scanClip = async (page, shot, geo) => page.evaluate(async ({ b64, geo }) => {
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = 'data:image/png;base64,' + b64; });
      const cv = document.createElement('canvas');
      cv.width = img.width; cv.height = img.height;
      const ctx = cv.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
      const cls = (x, y) => {
        const i = (y * cv.width + x) * 4;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        if (Math.abs(r - 184) <= 30 && Math.abs(g - 134) <= 30 && b <= 80) return 'G';
        if (r >= 245 && Math.abs(g - 217) <= 18 && Math.abs(b - 77) <= 24) return 'Y';
        if (Math.abs(r - 255) <= 10 && Math.abs(g - 240) <= 12 && Math.abs(b - 179) <= 16) return 'y';
        if (Math.abs(r - 204) <= 16 && Math.abs(g - 209) <= 16 && Math.abs(b - 215) <= 16) return 'L';
        if (r >= 236 && g >= 240 && b >= 230) return 'S';
        return '.';
      };
      const colAt = (x) => {
        let s = '';
        for (let y = 0; y < cv.height; y++) s += cls(x, y);
        return s;
      };
      const rowsIn = [];
      for (let y = 0; y < cv.height; y++) {
        let L = 0, G = 0, Y = 0, n = 0;
        for (let x = geo.xIn0; x <= geo.xIn1; x++) {
          const c = cls(x, y);
          if (c === 'L') L++;
          if (c === 'G') G++;
          if (c === 'Y') Y++;
          n++;
        }
        rowsIn.push({ line: L / n, gold: G / n, yellow: Y / n });
      }
      return {
        w: cv.width, h: cv.height,
        colHi: colAt(geo.xHi), colLo: colAt(geo.xLo), colBand: colAt(geo.xBand),
        rowsIn,
      };
    }, { b64: shot.toString('base64'), geo });

    // 列の走査文字列から、見出しの地色の直上にある金の帯の
    // 長さ（device px）を数える
    const stripAbove = (col, fillChar, fromIdx) => {
      const fill = col.indexOf(fillChar, fromIdx);
      expect(fill).toBeGreaterThan(0);
      let n = 0;
      for (let i = fill - 1; i >= 0 && col[i] === 'G'; i--) n++;
      return { len: n, fillIdx: fill };
    };

    // 分割表・広い表に共通の確認（a）（b）（d）と、黄色の
    // 下の白線なし（a の一部）
    const expectSeam = (res, geo) => {
      // (d) ハイライト中の翻の上の帯 = 他の列の上の帯 = 4px
      const hi = stripAbove(res.colHi, 'Y', 0);
      const lo = stripAbove(res.colLo, 'S', 10);
      expect(hi.len).toBe(8); // 4 CSS px（DSF=2）
      expect(lo.len).toBe(8);
      // (b) 金の縦帯が見出しの途中から本体の途中まで金で連続
      const bandSeg = res.colBand.slice(geo.yHanMid, geo.yGvMid + 1);
      expect(bandSeg).not.toContain('L');
      expect(bandSeg).not.toContain('S');
      expect([...bandSeg].every((c) => c === 'G')).toBe(true);
      // (a) 黄色い塗りの真下はシール（薄線）。間にほぼ白の
      // 行（地色の下辺）が残らない
      const lastY = res.colHi.lastIndexOf('Y');
      expect(lastY).toBeGreaterThan(hi.fillIdx);
      let lineIdx = -1;
      for (let i = lastY + 1; i < res.colHi.length; i++) {
        if (res.colHi[i] === 'L') { lineIdx = i; break; }
      }
      expect(lineIdx).toBeGreaterThan(lastY);
      expect(lineIdx - lastY).toBeLessThanOrEqual(2); // 混色の1行まで許す
      for (let i = lastY + 1; i < lineIdx; i++) expect(res.colHi[i]).not.toBe('S');
      // シールの行では、帯と帯の間は薄線が通り、金は無い
      expect(res.rowsIn[lineIdx].line).toBeGreaterThanOrEqual(0.9);
      expect(res.rowsIn[lineIdx].gold).toBe(0);
      // 見出しセルの内側の下端（金の帯があれば金になる場所）
      // も黄色のまま（下の金の帯は引いていない）
      expect(res.rowsIn[geo.yInside].gold).toBe(0);
      expect(res.rowsIn[geo.yInside].yellow).toBeGreaterThanOrEqual(0.9);
    };

    test('分割表：翻見出しの下に金帯が無く、縦帯は継ぎ目を貫き、上の帯は4px', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(APP_URL);
      await select(page, { dealer: false, tsumo: true, fu: 30, han: 4 });
      await page.locator('[data-mode="table"]').click();
      await page.waitForTimeout(200);
      const g = await page.evaluate(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const card = document.querySelector('.tables-card');
        // アプリの自動スクロール（スムーズ）が落ち着くのを
        // 待ってから先頭に戻し、見出しが自然な位置にある
        // 状態で測る（スクロール中は本体の行が固定見出しの
        // 裏に潜り、rect が重なってしまうため）
        let prev = -1;
        for (let i = 0; i < 15 && card.scrollTop !== prev; i++) {
          prev = card.scrollTop;
          await sleep(150);
        }
        card.scrollTop = 0;
        await sleep(120);
        const t = [...document.querySelectorAll('#panel-table4 .score-split .full-table')]
          .find((x) => x.querySelector('.band-head').textContent.trim() === '子');
        const band = t.querySelector('.band-head').getBoundingClientRect();
        const han = t.querySelector('thead th.han-head.is-highlight').getBoundingClientRect();
        const hanLo = t.tHead.rows[1].children[2].getBoundingClientRect(); // 2翻
        const gv = t.querySelector('tbody td.guide-v').getBoundingClientRect();
        const clip = {
          x: Math.floor(hanLo.left) - 8, y: Math.floor(band.top) + 2,
          width: Math.ceil(han.right) + 8 - (Math.floor(hanLo.left) - 8),
          height: Math.ceil(gv.bottom) - (Math.floor(band.top) + 2),
        };
        const dev = (v) => Math.round(v * 2);
        return {
          clip,
          geo: {
            xHi: dev(han.left + 12 - clip.x), xLo: dev(hanLo.left + 12 - clip.x),
            xBand: dev(han.left + 1 - clip.x),
            xIn0: dev(han.left + 6 - clip.x), xIn1: dev(han.right - 6 - clip.x),
            yHanMid: dev((han.top + han.bottom) / 2 - clip.y),
            yGvMid: dev((gv.top + gv.bottom) / 2 - clip.y),
            yInside: dev(han.bottom - 2 - clip.y),
          },
        };
      });
      const shot = await page.screenshot({ clip: g.clip });
      const res = await scanClip(page, shot, g.geo);
      expect(res.h).toBe(g.clip.height * 2); // DSF=2 で撮れていること
      expectSeam(res, g.geo);
    });

    test('広い表：翻見出しの下に金帯が無く、縦帯は継ぎ目を貫き、上の帯は4px', async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(APP_URL);
      await select(page, { dealer: false, tsumo: true, fu: 30, han: 4 });
      await page.waitForTimeout(200);
      const g = await page.evaluate(() => {
        const t = document.querySelector('#panel-table4 .score-wide .full-table');
        const side = t.querySelector('thead tr:first-child th.side-head:last-child').getBoundingClientRect();
        const han = t.querySelector('thead th.han-head.is-highlight').getBoundingClientRect();
        const hanLo = t.tHead.rows[1].children[5].getBoundingClientRect(); // 子の2翻
        const gv = t.querySelector('tbody td.guide-v').getBoundingClientRect();
        const clip = {
          x: Math.floor(hanLo.left) - 8, y: Math.floor(side.top) + 2,
          width: Math.ceil(han.right) + 8 - (Math.floor(hanLo.left) - 8),
          height: Math.ceil(gv.bottom) - (Math.floor(side.top) + 2),
        };
        const dev = (v) => Math.round(v * 2);
        return {
          clip,
          geo: {
            xHi: dev(han.left + 12 - clip.x), xLo: dev(hanLo.left + 12 - clip.x),
            xBand: dev(han.left + 1 - clip.x),
            xIn0: dev(han.left + 6 - clip.x), xIn1: dev(han.right - 6 - clip.x),
            yHanMid: dev((han.top + han.bottom) / 2 - clip.y),
            yGvMid: dev((gv.top + gv.bottom) / 2 - clip.y),
            yInside: dev(han.bottom - 2 - clip.y),
          },
        };
      });
      const shot = await page.screenshot({ clip: g.clip });
      const res = await scanClip(page, shot, g.geo);
      expect(res.h).toBe(g.clip.height * 2);
      expectSeam(res, g.geo);
    });

    test('分割表：符セルの該当セル側に金帯が無く、薄い罫線が残る', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(APP_URL);
      await select(page, { dealer: false, tsumo: true, fu: 30, han: 4 });
      await page.locator('[data-mode="table"]').click();
      await page.waitForTimeout(200);
      const g = await page.evaluate(() => {
        const t = [...document.querySelectorAll('#panel-table4 .score-split .full-table')]
          .find((x) => x.querySelector('.band-head').textContent.trim() === '子');
        const cross = t.querySelector('tbody td.is-highlight');
        const row = cross.closest('tr');
        const fu = row.children[0];
        const rowR = row.getBoundingClientRect();
        const fuR = fu.getBoundingClientRect();
        const clip = {
          x: Math.floor(fuR.left) + 2, y: Math.floor(rowR.top) + 2,
          width: Math.ceil(fuR.right) + 16 - (Math.floor(fuR.left) + 2),
          height: Math.ceil(rowR.bottom) - 2 - (Math.floor(rowR.top) + 2),
        };
        return {
          clip,
          cls: fu.className,
          boundary: Math.round((fuR.right - clip.x) * 2),
        };
      });
      // 前提：符セルが is-highlight + guide-hl であること
      expect(g.cls).toContain('is-highlight');
      expect(g.cls).toContain('guide-hl');
      const shot = await page.screenshot({ clip: g.clip });
      const mid = await page.evaluate(async (b64) => {
        const img = new Image();
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = 'data:image/png;base64,' + b64; });
        const cv = document.createElement('canvas');
        cv.width = img.width; cv.height = img.height;
        const ctx = cv.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
        const y = Math.floor(cv.height / 2);
        let s = '';
        for (let x = 0; x < cv.width; x++) {
          const i = (y * cv.width + x) * 4;
          const r = d[i], gg = d[i + 1], b = d[i + 2];
          if (Math.abs(r - 184) <= 30 && Math.abs(gg - 134) <= 30 && b <= 80) s += 'G';
          else if (r >= 245 && Math.abs(gg - 217) <= 18 && Math.abs(b - 77) <= 24) s += 'Y';
          else if (Math.abs(r - 204) <= 16 && Math.abs(gg - 209) <= 16 && Math.abs(b - 215) <= 16) s += 'L';
          else if (r >= 236 && gg >= 240 && b >= 230) s += 'S';
          else s += '.';
        }
        return s;
      }, shot.toString('base64'));
      // 行の真ん中の高さでは、境界の前後に金が無い（帯が
      // あれば境界をまたいで金のランができる）。符セル自身の
      // 左の帯は対象外なので、境界の手前16pxから先だけを見る
      expect(mid.slice(g.boundary - 16)).not.toContain('G');
      // 符セルの中は黄色（前提の確認）
      expect(mid[g.boundary - 12]).toBe('Y');
      // 境界の前後に薄い罫線（セルの右辺）が残っている
      const around = mid.slice(g.boundary - 5, g.boundary + 5);
      expect(around).toContain('L');
    });
  });

  // ==== 外枠の保護と見出し同士の重なり順（#49 追加フィードバック第3弾） ====
  // 実機QAで見つかった2件を守る：
  // (1) ハイライトの金の帯が表の外枠（左辺・上辺）を金で塗り
  //     替える → その辺に接するセルの ::after の基点を内側へ
  //     1pxずらし、帯を外枠の内側に引く。右辺・下辺は表自身の
  //     border がセルの外側にあって帯が届かないため、ずらさない
  //     （ずらすとセルの薄い罫線が帯と枠の間に顔を出す）
  // (2) ワイド表で、符・役見出し（rowspan、固定1行目の層
  //     z-index:6）の右罫線が、隣のハイライト中の翻見出し
  //     （2行目の層 z-index:5）の金の縦帯を上塗りし、帯が
  //     細って白っぽい筋に見える → ハイライト中の翻見出しを
  //     同じ層（z-index:6）へ上げ、金の帯を本来の4px幅にする
  test('重なり順：ワイド表のハイライト中の翻見出しは符・役見出しと同じ層（z-index:6）', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(APP_URL);
    await select(page, { dealer: false, tsumo: true, fu: 30, han: 4 });
    const m = await page.evaluate(() => {
      const t = document.querySelector('#panel-table4 .score-wide .full-table');
      const han = t.querySelector('thead th.han-head.is-highlight');
      const hanPlain = [...t.querySelectorAll('thead th.han-head')].find((x) => !x.classList.contains('is-highlight'));
      const sideFirst = t.querySelector('thead tr:first-child th');
      const sideChild = t.querySelector('thead th.side-head.is-highlight-soft');
      const cross = t.querySelector('tbody td.guide-cross');
      const after = (el) => getComputedStyle(el, '::after');
      return {
        hanZ: getComputedStyle(han).zIndex,
        hanPlainZ: getComputedStyle(hanPlain).zIndex,
        firstLeft: after(sideFirst).left, firstTop: after(sideFirst).top,
        childSideTop: after(sideChild).top, childSideLeft: after(sideChild).left,
        hanTop: after(han).top,
        crossRight: after(cross).right,
      };
    });
    // ハイライト中の翻見出しだけが1行目と同じ層へ上がる
    expect(m.hanZ).toBe('6');
    expect(m.hanPlainZ).toBe('5');
    // 外枠の保護：先頭列のセルの帯は左へはみ出さず、先頭行の
    // セルの帯は上へはみ出さない（基点が内側へ1pxずれる）
    expect(m.firstLeft).toBe('0px');
    expect(m.firstTop).toBe('0px');
    expect(m.childSideTop).toBe('0px');
    // 対象外の辺は従来どおり（子の側見出しの左辺は内部の境界、
    // 2行目の翻見出しの上辺、先頭列でないセルの右辺）
    expect(m.childSideLeft).toBe('-1px');
    expect(m.hanTop).toBe('-1px');
    expect(m.crossRight).toBe('-1px');
  });

  test('帯の基点（スマホ分割表）：バンドと符セルの帯は外枠の内側、右辺・下辺は従来どおり', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(APP_URL);
    await select(page, { dealer: false, tsumo: true, fu: 110, han: 4 });
    await page.locator('[data-mode="table"]').click();
    const m = await page.evaluate(() => {
      const t = [...document.querySelectorAll('#panel-table4 .score-split .full-table')]
        .find((x) => x.querySelector('.band-head').textContent.trim() === '子');
      const band = t.querySelector('.band-head');
      const fu = t.querySelector('tbody th.fu-cell.is-highlight');
      const cross = t.querySelector('tbody td.guide-cross');
      const after = (el) => getComputedStyle(el, '::after');
      return {
        bandLeft: after(band).left, bandTop: after(band).top,
        fuLeft: after(fu).left,
        crossRight: after(cross).right, crossBottom: after(cross).bottom,
        fuBottom: after(fu).bottom,
      };
    });
    // 左辺・上辺に接するセルの帯は内側へ1pxずれる
    expect(m.bandLeft).toBe('0px');
    expect(m.bandTop).toBe('0px');
    expect(m.fuLeft).toBe('0px');
    // 右辺・下辺は表自身の枠がセルの外側にあるため、ずらさない
    expect(m.crossRight).toBe('-1px');
    expect(m.crossBottom).toBe('-1px');
    expect(m.fuBottom).toBe('-1px');
  });

  // 画素の確認（条項8の補助）：DSF=2 で、外枠の列・行が枠色の
  // まま残り、金の帯がその内側に来ること。あわせて (2) の境界
  // では、符・役の地色と金の帯の間に薄線の筋が入らず、帯が
  // 4 CSS px の幅で地色に直接接すること
  test.describe('画素(DSF2)：外枠の保護と白い筋の解消（#49 第3弾）', () => {
    test.use({ deviceScaleFactor: 2 });

    // 画素分類：G=金、Y=ハイライトの黄色、D=符・役見出しの
    // 地色（--head-deep）、L=薄線色、F=枠色、その他=.
    const scanClip = async (page, shot, geo) => page.evaluate(async ({ b64, geo }) => {
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = 'data:image/png;base64,' + b64; });
      const cv = document.createElement('canvas');
      cv.width = img.width; cv.height = img.height;
      const ctx = cv.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
      const cls = (x, y) => {
        const i = (y * cv.width + x) * 4;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        if (Math.abs(r - 184) <= 30 && Math.abs(g - 134) <= 30 && b <= 80) return 'G';
        if (r >= 245 && Math.abs(g - 217) <= 18 && Math.abs(b - 77) <= 24) return 'Y';
        if (Math.abs(r - 221) <= 18 && Math.abs(g - 225) <= 18 && Math.abs(b - 229) <= 18) return 'D';
        if (Math.abs(r - 204) <= 16 && Math.abs(g - 209) <= 16 && Math.abs(b - 215) <= 16) return 'L';
        if (Math.abs(r - 67) <= 18 && Math.abs(g - 72) <= 18 && Math.abs(b - 79) <= 18) return 'F';
        return '.';
      };
      const rows = [];
      for (let y = 0; y < cv.height; y++) {
        let s = '';
        for (let x = 0; x < cv.width; x++) s += cls(x, y);
        rows.push(s);
      }
      return { w: cv.width, h: cv.height, rows };
    }, { b64: shot.toString('base64'), geo });
    const at = (res, x, y) => res.rows[y][x];
    const rowAt = (res, y, x0, x1) => res.rows[y].slice(x0, x1 + 1);

    test('分割表：バンドと符セルの左・上の外枠は枠色のまま、金の帯はその内側', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(APP_URL);
      await select(page, { dealer: false, tsumo: true, fu: 30, han: 4 });
      await page.locator('[data-mode="table"]').click();
      await page.waitForTimeout(200);
      const g = await page.evaluate(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const card = document.querySelector('.tables-card');
        // アプリの自動スクロール（スムーズ）が落ち着くのを待って
        // から先頭に戻し、見出しが自然な位置にある状態で測る
        // （PR #55 の分割表フェンスと同じ手順）
        let prev = -1;
        for (let i = 0; i < 15 && card.scrollTop !== prev; i++) {
          prev = card.scrollTop;
          await sleep(150);
        }
        card.scrollTop = 0;
        await sleep(120);
        const t = [...document.querySelectorAll('#panel-table4 .score-split .full-table')]
          .find((x) => x.querySelector('.band-head').textContent.trim() === '子');
        const band = t.querySelector('.band-head').getBoundingClientRect();
        const cross = t.querySelector('tbody td.is-highlight').getBoundingClientRect();
        const row = t.querySelector('tbody td.is-highlight').closest('tr').getBoundingClientRect();
        const clip = {
          x: Math.floor(band.left) - 4, y: Math.floor(band.top) - 4,
          width: Math.ceil(cross.right) + 4 - (Math.floor(band.left) - 4),
          height: Math.ceil(row.bottom) + 4 - (Math.floor(band.top) - 4),
        };
        const dev = (v) => Math.round(v * 2);
        return {
          clip,
          fx: dev(band.left - clip.x) - 2, // 左の外枠はセルの外側（2 device px）
          fy: dev(band.top - clip.y), // 上の外枠は先頭行セル自身の上辺（2 device px）
          bandMidY: dev((band.top + band.bottom) / 2 - clip.y),
          rowMidY: dev((row.top + row.bottom) / 2 - clip.y),
          topScanX: dev(band.left + 30 - clip.x),
        };
      });
      const shot = await page.screenshot({ clip: g.clip });
      const res = await scanClip(page, shot, g);
      expect(res.h).toBe(g.clip.height * 2); // DSF=2 で撮れていること
      // 左の外枠（バンド区間・該当行区間とも枠色で、金は内側）
      for (const y of [g.bandMidY, g.rowMidY]) {
        expect(at(res, g.fx, y)).toBe('F');
        expect(at(res, g.fx + 1, y)).toBe('F');
        expect(at(res, g.fx + 2, y)).toBe('G');
      }
      // 上の外枠（枠色で、金はその下）。枠の描画開始行はバンド位置の
      // 端数で ±1 device px ずれるため、算出行の近傍から「F,F,G」の
      // 並び（枠2px＋その下に金）を探して判定する（Issue #70 で堅牢化：
      // 筐体カラースイッチ導入で電卓カードの高さが変わり、端数が反転した）
      let topFrameOk = false;
      for (let y = g.fy - 2; y <= g.fy + 2 && !topFrameOk; y++) {
        topFrameOk = at(res, g.topScanX, y) === 'F'
          && at(res, g.topScanX, y + 1) === 'F'
          && at(res, g.topScanX, y + 2) === 'G';
      }
      expect(topFrameOk).toBe(true);
    });

    // 符・役見出しとハイライト中の翻見出しの境界（(2) の現場）を
    // 横に走査する共通の確認：地色 D → 金 G（4px）→ 黄色 Y の順で、
    // 間に薄線 L の筋が入らないこと
    const expectBoundary = async (page, panelSelector, scrollPanel) => {
      const g = await page.evaluate(async ({ panelSelector, scrollPanel }) => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const card = document.querySelector('.tables-card');
        // 自動スクロールが落ち着いてから測る（行き先のずらしも同様）
        let prev = -1;
        for (let i = 0; i < 15 && card.scrollTop !== prev; i++) {
          prev = card.scrollTop;
          await sleep(150);
        }
        const t = document.querySelector(panelSelector);
        if (scrollPanel) {
          card.scrollTop += t.getBoundingClientRect().top - card.getBoundingClientRect().top - 16;
          await sleep(120);
        }
        const fu = t.querySelector('thead th.fu-head').getBoundingClientRect();
        const han = t.querySelector('thead th.han-head.is-highlight').getBoundingClientRect();
        const clip = {
          x: Math.floor(fu.left) + 10, y: Math.floor(han.top) + 2,
          width: Math.ceil(han.right) - 10 - (Math.floor(fu.left) + 10),
          height: Math.ceil(han.bottom) - 2 - (Math.floor(han.top) + 2),
        };
        const dev = (v) => Math.round(v * 2);
        return {
          clip,
          midY: dev((han.top + han.bottom) / 2 - clip.y),
          b0: dev(fu.right - clip.x) - 30, b1: dev(fu.right - clip.x) + 30,
        };
      }, { panelSelector, scrollPanel });
      const shot = await page.screenshot({ clip: g.clip });
      const res = await scanClip(page, shot, g);
      const s = rowAt(res, g.midY, g.b0, g.b1);
      // 境界の前後に薄線の筋が無い
      expect(s).not.toContain('L');
      // 地色 → 金 → 黄色 の順に並ぶ
      const dIdx = s.lastIndexOf('D');
      const yIdx = s.indexOf('Y', dIdx);
      expect(dIdx).toBeGreaterThanOrEqual(0);
      expect(yIdx).toBeGreaterThan(dIdx);
      // 金の帯は本来の幅（4 CSS px = 8 device px）
      const between = s.slice(dIdx + 1, yIdx);
      expect([...between].every((c) => c === 'G')).toBe(true);
      expect(between.length).toBeGreaterThanOrEqual(8);
    };

    test('表5ワイド：役見出しと子のロン見出しの境界に白い筋が無く、金の帯が4px', async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(APP_URL);
      await select(page, { dealer: false, tsumo: false, fu: 30, han: 5 });
      await page.waitForTimeout(200);
      await expectBoundary(page, '#panel-table5 .score-wide .full-table', true);
    });

    test('表4ワイド：符見出しと子の1翻見出しの境界に白い筋が無く、金の帯が4px', async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(APP_URL);
      await select(page, { dealer: false, tsumo: true, fu: 30, han: 1 });
      await page.waitForTimeout(200);
      await expectBoundary(page, '#panel-table4 .score-wide .full-table', false);
    });

    test('分割表（最終行）：右・下の外枠も枠色のまま、金の帯がセルの罫線までで止まる', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(APP_URL);
      await select(page, { dealer: false, tsumo: true, fu: 110, han: 4 });
      await page.locator('[data-mode="table"]').click();
      await page.waitForTimeout(200);
      const g = await page.evaluate(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const card = document.querySelector('.tables-card');
        // 自動スクロールが落ち着いてから最下部へ寄せて測る
        let prev = -1;
        for (let i = 0; i < 15 && card.scrollTop !== prev; i++) {
          prev = card.scrollTop;
          await sleep(150);
        }
        card.scrollTop = card.scrollHeight;
        await sleep(150);
        const t = [...document.querySelectorAll('#panel-table4 .score-split .full-table')]
          .find((x) => x.querySelector('.band-head').textContent.trim() === '子');
        const cross = t.querySelector('tbody td.is-highlight').getBoundingClientRect();
        const fu = t.querySelector('tbody th.fu-cell.is-highlight').getBoundingClientRect();
        const clip = {
          x: Math.floor(fu.left) - 4, y: Math.floor(cross.top) - 4,
          width: Math.ceil(cross.right) + 6 - (Math.floor(fu.left) - 4),
          height: Math.ceil(cross.bottom) + 6 - (Math.floor(cross.top) - 4),
        };
        const dev = (v) => Math.round(v * 2);
        return {
          clip,
          rx: dev(cross.right - clip.x), by: dev(cross.bottom - clip.y),
          midY: dev((cross.top + cross.bottom) / 2 - clip.y),
          midX: dev((cross.left + cross.right) / 2 - clip.x),
          fuMidX: dev((fu.left + fu.right) / 2 - clip.x),
        };
      });
      const shot = await page.screenshot({ clip: g.clip });
      const res = await scanClip(page, shot, g);
      expect(res.h).toBe(g.clip.height * 2);
      // 右の外枠：金の帯の直後に枠色が続く（間に薄線は入らない。
      // 端数の寄りで境界の device 行が前後するため、帯→枠の
      // 並び順と連続性で判定する）
      const rowSeg = [...Array(13)].map((_, i) => at(res, g.rx - 8 + i, g.midY)).join('');
      const rGi = rowSeg.lastIndexOf('G');
      const rFi = rowSeg.indexOf('F', rGi);
      expect(rGi).toBeGreaterThanOrEqual(0);
      expect(rFi).toBe(rGi + 1);
      expect(rowSeg[rFi + 1]).toBe('F');
      expect(rowSeg).not.toContain('L');
      // 下の外枠：該当セル・符セルとも、金の帯の直下が枠色
      for (const x of [g.midX, g.fuMidX]) {
        const colSeg = [...Array(13)].map((_, i) => at(res, x, g.by - 8 + i)).join('');
        const gi = colSeg.lastIndexOf('G');
        const fi = colSeg.indexOf('F', gi);
        expect(gi).toBeGreaterThanOrEqual(0);
        expect(fi).toBe(gi + 1);
        expect(colSeg[fi + 1]).toBe('F');
        expect(colSeg).not.toContain('L');
      }
    });
  });

  // ==== ハイライトの輪郭とガイド線の描画方式（#49 追加フィードバック） ====
  // 線はセルの ::after の背景の帯で罫線より上の層に描き、隣同士で
  // 重ねて1本につなぐ。inset shadow（罫線の下の層）には残さない。
  // 帯の色は辺ごとのカスタムプロパティ（--gt/--gb/--gl/--gr）、
  // 太さは --gw で持ち、背景サイズにも 4px で出る（弱いハイライトの
  // 輪郭も 4px に統一。#49 実機QAフィードバック）。
  test('ガイド線と輪郭は ::after の背景の帯（4px）で、box-shadow に残っていない', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(APP_URL);
    // モックで確認した組み合わせ（子・ツモ・30符・4翻）
    await select(page, { dealer: false, tsumo: true, fu: 30, han: 4 });
    const m = await page.evaluate(() => {
      const after = (el) => {
        const s = getComputedStyle(el, '::after');
        return {
          gw: s.getPropertyValue('--gw').trim(),
          top: s.getPropertyValue('--gt').trim(),
          bottom: s.getPropertyValue('--gb').trim(),
          left: s.getPropertyValue('--gl').trim(),
          right: s.getPropertyValue('--gr').trim(),
          size: s.backgroundSize,
        };
      };
      const t4 = document.querySelector('#panel-table4 .score-wide .full-table');
      const cross = t4.querySelector('tbody td.guide-cross');
      const hl = t4.querySelector('tbody .guide-hl');
      const gv = t4.querySelector('tbody td.guide-v');
      const gh = t4.querySelector('tbody td.guide-h');
      const vt = t4.querySelector('thead th.guide-vt');
      const soft = t4.querySelector('thead th.is-highlight-soft');
      // 輪郭だけの規則（ガイドと重ならない素の is-highlight）も単体で守る
      const plain = document.querySelector('#panel-table5 .score-wide .full-table tbody td');
      plain.classList.add('is-highlight');
      const plainAfter = after(plain);
      plain.classList.remove('is-highlight');
      return {
        cross: { after: after(cross), shadow: getComputedStyle(cross).boxShadow, pos: getComputedStyle(cross).position },
        hl: { after: after(hl), shadow: getComputedStyle(hl).boxShadow, pos: getComputedStyle(hl).position },
        gv: { after: after(gv), shadow: getComputedStyle(gv).boxShadow },
        gh: { after: after(gh), shadow: getComputedStyle(gh).boxShadow },
        vt: { after: after(vt), shadow: getComputedStyle(vt).boxShadow, pos: getComputedStyle(vt).position },
        soft: { after: after(soft), shadow: getComputedStyle(soft).boxShadow, bg: getComputedStyle(soft).backgroundColor },
        plainAfter,
      };
    });
    const GHEX = '#b8860b'; // --guide-line / --highlight-ring（同値）
    const SIZE4 = '100% 4px, 100% 4px, 4px 100%, 4px 100%';
    // 該当セル（guide-cross が is-highlight の輪郭に勝つ）：四方4pxの金
    expect(m.cross.after).toEqual({ gw: '4px', top: GHEX, bottom: GHEX, left: GHEX, right: GHEX, size: SIZE4 });
    expect(m.cross.shadow).toBe('none');
    expect(m.cross.pos).toBe('relative');
    // 符セル（guide-hl）：該当セルに面する右辺だけ帯を引かない
    // （金線を一本につなげる。#49 追加フィードバック第2弾）。
    // 他の3辺は金
    expect(m.hl.after).toEqual({ gw: '4px', top: GHEX, bottom: GHEX, left: GHEX, right: 'transparent', size: SIZE4 });
    expect(m.hl.shadow).toBe('none');
    expect(m.hl.pos).toBe('relative');
    // 列の途中（guide-v）：左右だけ金、上下は透明（線を引かない）
    expect(m.gv.after).toEqual({ gw: '4px', top: 'transparent', bottom: 'transparent', left: GHEX, right: GHEX, size: SIZE4 });
    expect(m.gv.shadow).toBe('none');
    // 行の途中（guide-h）：上下だけ金、左右は透明
    expect(m.gh.after).toEqual({ gw: '4px', top: GHEX, bottom: GHEX, left: 'transparent', right: 'transparent', size: SIZE4 });
    expect(m.gh.shadow).toBe('none');
    // 見出し（guide-vt）：左右だけ金。上の帯はバンド・側見出し
    // の下の帯と二重になるため引かず、下の帯はシール（薄線）
    // を通すため引かない（#49 追加フィードバック第2弾）。
    // box-shadow は輪郭ではなく継ぎ目の塗り（シール）だけが
    // 残る。基点は sticky のまま
    expect(m.vt.after).toEqual({ gw: '4px', top: 'transparent', bottom: 'transparent', left: GHEX, right: GHEX, size: SIZE4 });
    expect(m.vt.shadow).toBe(`${LINE} 0px 1px 0px 0px`);
    expect(m.vt.pos).toBe('sticky');
    // 弱いハイライト（広型の側見出し）：輪郭は他とそろえて4px。
    // 背景も --highlight-soft に変わる（従来からの挙動の確認）
    expect(m.soft.after).toEqual({
      gw: '4px', top: GHEX, bottom: GHEX, left: GHEX, right: GHEX,
      size: SIZE4,
    });
    expect(m.soft.shadow).toBe(NO_SEAL);
    expect(m.soft.bg).toBe('rgb(255, 240, 179)'); // --highlight-soft
    // 素の is-highlight の輪郭も ::after の4px
    expect(m.plainAfter).toEqual({ gw: '4px', top: GHEX, bottom: GHEX, left: GHEX, right: GHEX, size: SIZE4 });
  });

  test('スマホ分割表でも見出しは sticky のまま、本文セルが ::after の基点になる', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(APP_URL);
    await select(page, { dealer: false, tsumo: true, fu: 30, han: 4 });
    await page.locator('[data-mode="table"]').click();
    const m = await page.evaluate(() => {
      const t = document.querySelectorAll('#panel-table4 .score-split .full-table')[1]; // 子の表
      const vt = t.querySelector('thead th.guide-vt');
      const cross = t.querySelector('tbody td.guide-cross');
      const band = t.querySelector('.band-head');
      return {
        vtPos: getComputedStyle(vt).position,
        vtGw: getComputedStyle(vt, '::after').getPropertyValue('--gw').trim(),
        crossPos: getComputedStyle(cross).position,
        bandGw: getComputedStyle(band, '::after').getPropertyValue('--gw').trim(),
        bandBg: getComputedStyle(band).backgroundColor,
        bandSoft: band.classList.contains('is-highlight-soft'),
      };
    });
    expect(m.vtPos).toBe('sticky');
    expect(m.vtGw).toBe('4px');
    expect(m.crossPos).toBe('relative');
    // バンド見出し：弱いハイライトの輪郭は4pxに統一（#49 実機QA）
    expect(m.bandGw).toBe('4px');
    // バンド見出しにも弱いハイライトの背景が効く（#49 実機QA：
    // .band-head の背景指定が詳細度で勝ち、ハイライトしなかった）
    expect(m.bandSoft).toBe(true);
    expect(m.bandBg).toBe('rgb(255, 240, 179)'); // --highlight-soft
  });

  test('画素：ガイド線が格子の交点を金色のまま通る（広い表）', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(APP_URL);
    await select(page, { dealer: false, tsumo: true, fu: 30, han: 4 });
    await page.waitForTimeout(200);
    const geo = await page.evaluate(() => {
      const t4 = document.querySelector('#panel-table4 .score-wide .full-table');
      const gv = t4.querySelectorAll('tbody td.guide-v');
      const gh = t4.querySelector('tbody td.guide-h');
      const r0 = gv[0].getBoundingClientRect();
      const rh = gh.getBoundingClientRect();
      // 縦線×横の格子線の交点：guide-v の左の帯のまま、上の行の下辺
      // （薄い横線が通る画素行）を金が塗り切っているか
      const pV = { x: Math.floor(r0.left) + 1, y: Math.floor(r0.bottom) - 1 };
      // 横線×縦の格子線の交点：guide-h の上の帯のまま、左隣セルの
      // 右辺（薄い縦線が通る画素列）を金が塗り切っているか
      const pH = { x: Math.floor(rh.right) - 1, y: Math.floor(rh.top) + 1 };
      // 見出しと本体の境目：guide-v の列のまま、見出し行の下辺
      // （枠色の横線が通る画素行）でも金がつながっているか
      const pT = { x: Math.floor(r0.left) + 1, y: Math.floor(r0.top) - 1 };
      const pts = [pV, pH, pT];
      const x = Math.min(...pts.map((p) => p.x)) - 6, y = Math.min(...pts.map((p) => p.y)) - 6;
      const w = Math.max(...pts.map((p) => p.x)) + 6 - x, h = Math.max(...pts.map((p) => p.y)) + 6 - y;
      return {
        clip: { x, y, width: w, height: h },
        pV: { x: pV.x - x, y: pV.y - y }, pH: { x: pH.x - x, y: pH.y - y }, pT: { x: pT.x - x, y: pT.y - y },
      };
    });
    const shot = await page.screenshot({ clip: geo.clip });
    const px = await page.evaluate(async ({ b64, pV, pH, pT }) => {
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = 'data:image/png;base64,' + b64; });
      const cv = document.createElement('canvas');
      cv.width = img.width; cv.height = img.height;
      const ctx = cv.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const at = (p) => {
        const d = ctx.getImageData(p.x, p.y, 1, 1).data;
        return [d[0], d[1], d[2]];
      };
      return { v: at(pV), h: at(pH), t: at(pT) };
    }, { b64: shot.toString('base64'), pV: geo.pV, pH: geo.pH, pT: geo.pT });
    // 交点の画素は金（184,134,11）付近のはず。罫線に負けていれば
    // 薄線（211,221,210）や枠色、地色に寄る
    for (const p of [px.v, px.h, px.t]) {
      expect(Math.abs(p[0] - 184)).toBeLessThanOrEqual(25);
      expect(Math.abs(p[1] - 134)).toBeLessThanOrEqual(25);
      expect(Math.abs(p[2] - 11)).toBeLessThanOrEqual(30);
    }
  });
});


test.describe('画面サイズの逃げ道（#89）', () => {
  test('保証範囲の代表サイズでは全入力ボタンが画面内にある', async ({ page }) => {
    for (const [width, height] of [[360, 640], [375, 667], [390, 844], [768, 1024], [1024, 768], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      await page.goto(APP_URL);
      const bad = await page.evaluate(() => [...document.querySelectorAll('.panel-input button')]
        .filter((e) => e.offsetParent !== null)
        .filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > innerHeight + 1 || r.right > innerWidth + 1 || r.top < -1 || r.left < -1; })
        .map((e) => e.textContent.trim()));
      expect(bad, `${width}x${height}`).toEqual([]);
    }
  });

  test('高さ640px未満では入力パネル内スクロールで全ボタンへ到達できる', async ({ page }) => {
    for (const [width, height] of [[667, 375], [360, 500]]) {
      await page.setViewportSize({ width, height });
      await page.goto(APP_URL);
      const m = await page.evaluate(() => {
        const p = document.querySelector('.panel-input');
        const before = p.scrollHeight > p.clientHeight && getComputedStyle(p).overflowY === 'auto';
        p.scrollTop = p.scrollHeight;
        const bad = [...document.querySelectorAll('.panel-input button')]
          .filter((e) => e.offsetParent !== null)
          .filter((e) => e.getBoundingClientRect().bottom > innerHeight + 1)
          .map((e) => e.textContent.trim());
        return { before, bad };
      });
      expect(m.before, `${width}x${height} scrollable`).toBe(true);
      expect(m.bad, `${width}x${height} reachable`).toEqual([]);
    }
  });
});


test.describe('低背時アコーディオン（#92）', () => {
  test('高さ640px未満では入力中と結果表示で展開側が切り替わる', async ({ page }) => {
    await page.setViewportSize({ width: 667, height: 375 });
    await page.goto(APP_URL);
    await expect(page.locator('#low-display-bar')).toBeVisible();
    await expect(page.locator('.result')).toBeHidden();
    await expect(page.locator('.panel-input')).toBeVisible();
    await expect(page.locator('#low-panel-bar')).toBeHidden();

    await page.click('#btn-dealer');
    await page.click('#btn-ron');
    await page.click('#fu-chips button[data-fu="30"]');
    await page.click('#han-chips button[data-han="4"]');
    await expect(page.locator('.result')).toBeVisible();
    await expect(page.locator('#score-main')).toContainText('12,000');
    await expect(page.locator('.panel-input')).toBeHidden();
    await expect(page.locator('#low-panel-bar')).toBeVisible();
    const resultBox = await page.locator('.result').boundingBox();
    expect(resultBox.y + resultBox.height).toBeLessThanOrEqual(375);

    // 畳まれたバーの手動開閉
    await page.click('#low-panel-bar');
    await expect(page.locator('.panel-input')).toBeVisible();
    await expect(page.locator('.result')).toBeHidden();
    await page.click('#low-display-bar');
    await expect(page.locator('.result')).toBeVisible();
    await expect(page.locator('.panel-input')).toBeHidden();

    // Clrで入力中の状態へ戻る
    await page.click('#btn-clear');
    await expect(page.locator('#low-display-bar')).toBeVisible();
    await expect(page.locator('.result')).toBeHidden();
    await expect(page.locator('.panel-input')).toBeVisible();
  });


  test('低背時の内訳は中央に置かれ、収まらなければ内訳だけスクロールできる', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 600 });
    await page.goto(APP_URL);
    await page.click('#btn-dealer');
    await page.click('#btn-ron');
    await page.click('#fu-chips button[data-fu="30"]');
    await page.click('#han-chips button[data-han="4"]');
    const centerDiff = await page.evaluate(() => {
      const bd = document.querySelector('#display-breakdown').getBoundingClientRect();
      const mid = document.querySelector('.display-middle').getBoundingClientRect();
      return Math.abs((bd.top + bd.height / 2) - (mid.top + mid.height / 2));
    });
    expect(centerDiff).toBeLessThan(2);

    await page.setViewportSize({ width: 667, height: 300 });
    const scroll = await page.evaluate(() => {
      const bd = document.querySelector('#display-breakdown');
      const before = bd.scrollHeight > bd.clientHeight && getComputedStyle(bd).overflowY === 'auto';
      const rowEl = document.querySelector('#bd-rows tr:last-child');
      bd.scrollTop += rowEl.getBoundingClientRect().top - bd.getBoundingClientRect().top;
      const row = rowEl.getBoundingClientRect();
      const box = bd.getBoundingClientRect();
      return { before, rowVisible: row.bottom <= box.bottom + 1 && row.top >= box.top - 1 };
    });
    expect(scroll.before).toBe(true);
    expect(scroll.rowVisible).toBe(true);
  });


  test('低背時の早見表は表を常時表示し上部を統合ツールバーにする', async ({ page }) => {
    await page.setViewportSize({ width: 667, height: 375 });
    await page.goto(APP_URL);
    await page.click('#btn-dealer');
    await page.click('#btn-ron');
    await page.click('#fu-chips button[data-fu="30"]');
    await page.click('#han-chips button[data-han="4"]');
    // 上向き矢印は下向きと同じ文字の回転（色・大きさが完全に同じ）
    const chevron = await page.locator('#low-panel-bar .low-accordion-chevron').evaluate((e) => ({
      text: e.textContent,
      transform: getComputedStyle(e).transform,
    }));
    expect(chevron.text).toBe('▼');
    expect(chevron.transform).toBe('matrix(-1, 0, 0, -1, 0, 0)');
    const borders = await page.evaluate(() => ({
      mode: getComputedStyle(document.querySelector('.mode-strip')).borderTopColor,
      tri: getComputedStyle(document.querySelector('.tri-switch')).borderTopColor,
    }));
    expect(borders.mode).toBe(borders.tri);

    await page.click('.mode-seg[data-mode="table"]');
    await expect(page.locator('.tables-area')).toBeVisible();
    await expect(page.locator('.result')).toBeHidden();
    await expect(page.locator('#low-display-bar')).toBeVisible();
    await expect(page.locator('#low-display-summary')).toContainText('12,000点');

    // 要約バーはあくまで要約で、押しても遷移しない。内訳・筐体カラーは畳む
    await expect(page.locator('#btn-breakdown')).toBeHidden();
    await expect(page.locator('.color-switch')).toBeHidden();
    const rowPad = await page.evaluate(() => getComputedStyle(document.querySelector('.full-table tbody td')).paddingTop);
    expect(rowPad).toBe('4px');
    // 要約バーは表示専用：無効化され、aria-expandedも持たない
    await expect(page.locator('#low-display-bar')).toBeDisabled();
    await expect(page.locator('#low-display-bar')).not.toHaveAttribute('aria-expanded', /.*/);
    await expect(page.locator('.layout-main')).toHaveAttribute('data-mode', 'table');
    await expect(page.locator('.tables-area')).toBeVisible();
  });

  test('低背・狭幅ではバーのラベルが折れず要約に点数まで収まる', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 600 });
    await page.goto(APP_URL);
    await page.click('#btn-dealer');
    await page.click('#btn-ron');
    await page.click('#fu-chips button[data-fu="30"]');
    await page.click('#han-chips button[data-han="13"]');
    // 手動で開き直しても結果行がディスプレイからはみ出さない
    await page.click('#low-panel-bar');
    await page.click('#low-display-bar');
    const m = await page.evaluate(() => {
      const rb = document.querySelector('.result-bottom').getBoundingClientRect();
      const d = document.querySelector('.result').getBoundingClientRect();
      const sum = document.querySelector('#low-panel-summary');
      const label = document.querySelector('#low-panel-bar > span');
      return { rbLeft: rb.left, rbRight: rb.right, dLeft: d.left, dRight: d.right,
        summary: sum.textContent, sw: sum.scrollWidth, cw: sum.clientWidth,
        labelH: label.getBoundingClientRect().height };
    });
    expect(m.summary).toContain('48,000点');
    expect(m.sw).toBeLessThanOrEqual(m.cw + 1);
    expect(m.labelH).toBeLessThan(30);
    expect(m.rbLeft).toBeGreaterThanOrEqual(m.dLeft - 1);
    // 50符4翻（満貫）でも要約から符を省き、点数まで収まる
    await page.click('#low-panel-bar');
    await page.click('#fu-chips button[data-fu="50"]');
    await page.click('#han-chips button[data-han="4"]');
    const m2 = await page.evaluate(() => {
      const sum = document.querySelector('#low-display-summary');
      return { summary: sum.textContent, sw: sum.scrollWidth, cw: sum.clientWidth };
    });
    expect(m2.summary).toContain('12,000点');
    expect(m2.summary).not.toContain('50符');
    expect(m2.sw).toBeLessThanOrEqual(m2.cw + 1);
    // 最長の要約（親・ロン・110符・2翻・10,600点、20文字）も
    // 保証幅360pxで省略されない
    await page.setViewportSize({ width: 360, height: 600 });
    await page.evaluate(() => localStorage.setItem('msc.kiriage', '0'));
    await page.reload();
    await page.click('#btn-dealer');
    await page.click('#btn-ron');
    await page.click('#fu-chips button[data-fu="110"]');
    await page.click('#han-chips button[data-han="2"]');
    await page.click('#low-panel-bar');
    const m3 = await page.evaluate(() => {
      const sum = document.querySelector('#low-display-summary');
      return { summary: sum.textContent, sw: sum.scrollWidth, cw: sum.clientWidth };
    });
    expect(m3.summary).toBe('親・ロン・110符・2翻・10,600点');
    expect(m3.sw).toBeLessThanOrEqual(m3.cw + 1);
    expect(m.rbRight).toBeLessThanOrEqual(m.dRight + 1);
  });

  test('低背時のメモ帳は操作ボタンを上部へ統合しシート行を圧縮する', async ({ page }) => {
    await page.setViewportSize({ width: 667, height: 375 });
    await page.goto(APP_URL);
    await page.click('.mode-seg[data-mode="score"]');
    await expect(page.locator('#btn-breakdown')).toBeHidden();
    await expect(page.locator('.color-switch')).toBeHidden();
    await expect(page.locator('#btn-score-add-row')).toBeVisible();
    const calcH = await page.evaluate(() => document.querySelector('.calculator-card').getBoundingClientRect().height);
    expect(calcH).toBeLessThan(65);
    // 操作ボタンがモード切替と同じ上部パネルへ移っている
    const parent = await page.evaluate(() => document.querySelector('.score-toolbar').parentNode.className);
    expect(parent).toContain('panel-a');
    // 早見表と同じく上部に余白帯があり、スクロールしても
    // 見出し3行が帯の下に張り付いて動かず、重なって縮まない
    const head = await page.evaluate(() => {
      const area = document.querySelector('.score-area');
      const cell = (q) => document.querySelector(q).getBoundingClientRect();
      const before = [cell('.score-head-names th'), cell('.score-head-total td'), cell('.score-head-rank td')]
        .map((r) => [r.top, r.height]);
      area.scrollTop = 120;
      const a = area.getBoundingClientRect();
      const after = [cell('.score-head-names th'), cell('.score-head-total td'), cell('.score-head-rank td')]
        .map((r) => [r.top, r.height]);
      return { areaTop: a.top, before, after };
    });
    expect(head.after[0][0] - head.areaTop).toBeGreaterThanOrEqual(10);
    expect(head.after[0][0] - head.areaTop).toBeLessThanOrEqual(12);
    for (let i = 0; i < 3; i++) {
      expect(Math.abs(head.after[i][1] - head.before[i][1])).toBeLessThanOrEqual(1);
    }
    expect(Math.abs(head.after[1][0] - (head.after[0][0] + head.after[0][1]))).toBeLessThanOrEqual(1);
    expect(Math.abs(head.after[2][0] - (head.after[1][0] + head.after[1][1]))).toBeLessThanOrEqual(1);
    // 保証範囲へ戻すとシート内へ戻る
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(async () => page.evaluate(() => document.querySelector('.score-toolbar').parentNode.className)).toContain('score-area');
  });

  test('画素：低背シートの見出し上辺の罫線がスクロール中も残る', async ({ page }) => {
    await page.setViewportSize({ width: 915, height: 412 });
    await page.goto(APP_URL);
    await page.click('.mode-seg[data-mode="score"]');
    const geo = await page.evaluate(() => {
      const area = document.querySelector('.score-area');
      area.scrollTop = 200;
      const h = document.querySelector('.score-head-names th').getBoundingClientRect();
      return { x: h.left + 4, y: h.top - 2, w: Math.min(60, h.width - 8), h: 5 };
    });
    const shot = await page.screenshot({
      clip: { x: Math.floor(geo.x), y: Math.floor(geo.y), width: Math.floor(geo.w), height: geo.h },
    });
    const darkRows = await page.evaluate(async (b64) => {
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = 'data:image/png;base64,' + b64; });
      const cv = document.createElement('canvas');
      cv.width = img.width; cv.height = img.height;
      const ctx = cv.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
      let rows = 0;
      for (let y = 0; y < cv.height; y++) {
        let dark = 0;
        for (let x = 0; x < cv.width; x++) {
          const i = (y * cv.width + x) * 4;
          if (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2] < 100) dark++;
        }
        if (dark / cv.width > 0.8) rows++;
      }
      return rows;
    }, shot.toString('base64'));
    expect(darkRows).toBeGreaterThanOrEqual(1);
  });

  test('保証範囲内ではバーが出ず従来表示のまま', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(APP_URL);
    await expect(page.locator('#low-display-bar')).toBeHidden();
    await expect(page.locator('#low-panel-bar')).toBeHidden();
    await expect(page.locator('.result')).toBeVisible();
    await expect(page.locator('.panel-input')).toBeVisible();
    await page.click('#btn-dealer');
    await page.click('#btn-ron');
    await page.click('#fu-chips button[data-fu="30"]');
    await page.click('#han-chips button[data-han="4"]');
    await expect(page.locator('.result')).toBeVisible();
    await expect(page.locator('.panel-input')).toBeVisible();
  });
});

test.describe('おみくじ（#58／#60／#84／#86）', () => {
  // タイプライター表示が終わるまで待つ（本文の長さが安定したら完了）
  async function waitTyped(page) {
    let prev = -1;
    for (let i = 0; i < 40; i++) {
      const len = await page.evaluate(() => document.getElementById('egg-overlay')?.textContent.length ?? 0);
      if (len > 40 && len === prev) return len;
      prev = len;
      await page.waitForTimeout(400);
    }
    throw new Error('typing did not finish');
  }

  test('Clrを3秒以内に5回押すとおみくじが出て、変数5か所＋「となるでしょう」を含む', async ({ page }) => {
    await page.goto(APP_URL);
    for (let i = 0; i < 4; i++) await page.locator('#btn-clear').click();
    expect(await page.evaluate(() => document.getElementById('egg-overlay')?.classList.contains('show') ?? false)).toBe(false);
    await page.locator('#btn-clear').click();
    expect(await page.evaluate(() => document.getElementById('egg-overlay').classList.contains('show'))).toBe(true);
    await waitTyped(page);
    const info = await page.evaluate(() => {
      const el = document.getElementById('egg-overlay');
      return { text: el.textContent, vars: el.querySelectorAll('.egg-var').length };
    });
    expect(info.text.startsWith('\u3010\u4eca\u65e5\u306e\u904b\u52e2\uff1a')).toBe(true);
    expect(info.text).toContain('となるでしょう');
    expect(info.vars).toBe(5);
    expect(info.text).toMatch(/ラッキー牌は|危険牌は|正念場は|お出かけの際は/);
  });

  test('表示中は入力がロックされ、Clrで閉じると入力が戻る', async ({ page }) => {
    await page.goto(APP_URL);
    for (let i = 0; i < 5; i++) await page.locator('#btn-clear').click();
    expect(await page.evaluate(() => document.getElementById('egg-overlay').classList.contains('show'))).toBe(true);
    await page.evaluate(() => document.getElementById('btn-dealer').dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(await page.locator('#who-how').textContent()).toBe('');
    // 常時操作可能な満貫切上げも、おみくじ表示中だけはロックされる（#43）
    await page.evaluate(() => document.getElementById('btn-mangan').dispatchEvent(new MouseEvent('click', { bubbles: true })));
    await expect(page.locator('#mangan-btn-text')).toHaveText('ON');
    const manganLock = await page.evaluate(() => {
      const cs = getComputedStyle(document.querySelector('#btn-mangan'));
      return { opacity: parseFloat(cs.opacity), cursor: cs.cursor };
    });
    expect(manganLock.opacity).toBeLessThan(1);
    expect(manganLock.cursor).toBe('not-allowed');
    // ロック中はコントロールがグレーアウト＋押せないカーソルになる
    const lockStyle = await page.evaluate(() => {
      const b = document.querySelector('#btn-dealer');
      const cs = getComputedStyle(b);
      return { bodyClass: document.body.classList.contains('egg-on'), opacity: parseFloat(cs.opacity), cursor: cs.cursor };
    });
    expect(lockStyle.bodyClass).toBe(true);
    expect(lockStyle.opacity).toBeLessThan(1);
    expect(lockStyle.cursor).toBe('not-allowed');
    // 符・翻チップもグレーアウトし、早見表の数字もグレーになる
    const grey = await page.evaluate(() => {
      const chip = document.querySelector('#fu-chips button[data-fu="40"]');
      const ron = document.querySelector('#panel-table4 td .ron');
      return { chipOpacity: parseFloat(getComputedStyle(chip).opacity), ronColor: getComputedStyle(ron).color };
    });
    expect(grey.chipOpacity).toBeLessThan(1);
    expect(grey.ronColor).toBe('rgb(150, 152, 142)');
    await page.locator('#btn-clear').click();
    expect(await page.evaluate(() => document.getElementById('egg-overlay').classList.contains('show'))).toBe(false);
    expect(await page.evaluate(() => document.body.classList.contains('egg-on'))).toBe(false);
    await page.locator('#btn-dealer').click();
    expect((await page.locator('#who-how').textContent()).length).toBeGreaterThan(0);
  });

  test('運勢の配分は重み付き抽選（境界値で大吉／末吉／大凶になる）', async ({ page }) => {
    // Math.random を固定列にして、運勢の抽選だけを狙った値に差し替える。
    // 1回目が運勢の抽選、2回目は文型の選択に使われる
    const cases = [
      { r: 0.0, want: '大吉' },
      { r: 0.5, want: '末吉' },
      { r: 0.99, want: '大凶' },
    ];
    for (const c of cases) {
      await page.addInitScript((r) => {
        let n = 0;
        const orig = Math.random;
        Math.random = () => (n++ === 0 ? r : orig());
      }, c.r);
      await page.goto(APP_URL);
      for (let i = 0; i < 5; i++) await page.locator('#btn-clear').click();
      await expect.poll(() => page.evaluate(() =>
        document.querySelector('#egg-overlay .egg-var')?.textContent ?? ''
      )).toBe(c.want);
      await page.close();
      // 次のケース用に新しいページを開く
      if (c !== cases[cases.length - 1]) {
        const np = await page.context().newPage();
        page = np;
      }
    }
  });


  test('運勢ごとに選べる文型が分かれる（大吉は高気圧、大凶は低気圧）', async ({ page }) => {
    // random列：運勢 → 文型候補の位置 → 以降は各スロット先頭
    const cases = [
      { seq: [0.0, 0.99], want: ['大吉', 'ドラ乗り高気圧', 'ラッキー牌は發'] },
      { seq: [0.05, 0.99], want: ['吉', 'ドラ乗り高気圧', 'ラッキー牌は發'] },
      { seq: [0.2, 0.6], want: ['中吉', 'ドラ乗り高気圧', 'ラッキー牌は發'] },
      { seq: [0.4, 0.99], want: ['小吉', 'フリテン低気圧', '今日の危険牌は生牌の發'] },
      { seq: [0.99, 0.99], want: ['大凶', 'フリテン低気圧', '今日の危険牌は生牌の發'] },
    ];
    for (const c of cases) {
      await page.addInitScript((seq) => {
        let n = 0;
        Math.random = () => (n < seq.length ? seq[n++] : 0);
      }, c.seq);
      await page.goto(APP_URL);
      for (let i = 0; i < 5; i++) await page.locator('#btn-clear').click();
      await waitTyped(page);
      const text = await page.evaluate(() => document.getElementById('egg-overlay').textContent);
      for (const want of c.want) expect(text).toContain(want);
      expect(text).not.toContain('警報が発令中です');
      await page.close();
      if (c !== cases[cases.length - 1]) page = await page.context().newPage();
    }
  });



  test('凶・大凶の珍事型ではラッキー牌ではなく危険牌を予報する（#86）', async ({ page }) => {
    const cases = [
      { seq: [0.4, 0.7], want: ['小吉', '今日のラッキー牌は發'] },
      { seq: [0.8, 0.7], want: ['凶', '今日の危険牌は生牌の發'] },
      { seq: [0.99, 0.6], want: ['大凶', '今日の危険牌は生牌の發'] },
    ];
    for (const c of cases) {
      await page.addInitScript((seq) => {
        let n = 0;
        Math.random = () => (n < seq.length ? seq[n++] : 0);
      }, c.seq);
      await page.goto(APP_URL);
      for (let i = 0; i < 5; i++) await page.locator('#btn-clear').click();
      await waitTyped(page);
      const text = await page.evaluate(() => document.getElementById('egg-overlay').textContent);
      for (const want of c.want) expect(text).toContain(want);
      if (c.want[0] !== '小吉') expect(text).not.toContain('ラッキー牌');
      await page.close();
      if (c !== cases[cases.length - 1]) page = await page.context().newPage();
    }
  });

  test('結果はタブを閉じるまで固定され、再読み込み後も同じ（#84）', async ({ page }) => {
    await page.goto(APP_URL);
    for (let i = 0; i < 5; i++) await page.locator('#btn-clear').click();
    await waitTyped(page);
    const first = await page.evaluate(() => document.getElementById('egg-overlay').textContent);
    await page.locator('#btn-clear').click();
    for (let i = 0; i < 5; i++) await page.locator('#btn-clear').click();
    await waitTyped(page);
    expect(await page.evaluate(() => document.getElementById('egg-overlay').textContent)).toBe(first);
    await page.reload();
    for (let i = 0; i < 5; i++) await page.locator('#btn-clear').click();
    await waitTyped(page);
    expect(await page.evaluate(() => document.getElementById('egg-overlay').textContent)).toBe(first);
    expect(await page.evaluate(() => sessionStorage.getItem('msc.omikuji'))).toBeTruthy();
  });

  test('ゆっくり5回押しても出ない（3秒の窓）', async ({ page }) => {
    await page.goto(APP_URL);
    for (let i = 0; i < 4; i++) await page.locator('#btn-clear').click();
    await page.waitForTimeout(3200);
    await page.locator('#btn-clear').click();
    expect(await page.evaluate(() => document.getElementById('egg-overlay')?.classList.contains('show') ?? false)).toBe(false);
  });
});

test.describe('実物寄せルック（#57）', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(APP_URL);
  });

  test('初期カラーは白で、ダークテーマは廃止されている', async ({ page }) => {
    const m = await page.evaluate(() => ({
      cls: document.body.className,
      theme: document.documentElement.getAttribute('data-theme'),
      label: document.querySelector('#color-switch .cs-label').textContent,
      state: document.getElementById('color-name').textContent,
      oldBtn: document.getElementById('btn-theme'),
    }));
    expect(m.cls).toContain('real-look');
    expect(m.cls).toContain('t-white');
    expect(m.theme).toBeNull();
    expect(m.label).toBe('筐体カラー');
    expect(m.state).toBe('白');
    expect(m.oldBtn).toBeNull();
  });

  test('早見表のツモ数字がセルの枠からはみ出さない（PC／スマホ・ハイライト時）', async ({ page }) => {
    const scan = () => {
      const range = document.createRange();
      let worst = 0;
      document.querySelectorAll('#panel-table4 .tsumo, #panel-table5 .tsumo').forEach(el => {
        if (!el.checkVisibility()) return;
        const td = el.closest('td');
        if (!td) return;
        const cr = td.getBoundingClientRect();
        range.selectNodeContents(el);
        const r = range.getBoundingClientRect();
        worst = Math.max(worst, cr.left - r.left, r.right - cr.right);
      });
      return worst;
    };
    // PC：ツモ選択でハイライト（ツモ数字が太字900になる状態）
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(APP_URL);
    await select(page, { dealer: false, tsumo: true, fu: 30, han: 3 });
    expect(await page.evaluate(scan)).toBeLessThanOrEqual(1);
    // スマホ：子の分割表でツモハイライト
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(APP_URL);
    await select(page, { dealer: false, tsumo: true, fu: 30, han: 4 });
    await page.locator('.mode-seg[data-mode="table"]').click();
    expect(await page.evaluate(scan)).toBeLessThanOrEqual(1);
  });

  test('メモ帳に方眼は無く、モード名は「メモ帳」で、選択中のセグメントに色が付く', async ({ page }) => {
    const m = await page.evaluate(() => ({
      label: document.querySelector('.mode-seg[data-mode="score"]').textContent,
      bg: getComputedStyle(document.querySelector('.score-area')).backgroundImage,
    }));
    expect(m.label).toBe('メモ帳');
    // 方眼（#57 D4で不採用）の格子グラデーションが残っていないこと
    expect(m.bg).not.toContain('color-mix');
    // 選択中のモードセグメントは緑に色付くこと（QAフィードバック）
    const seg = await page.evaluate(() => {
      const el = document.querySelector('.mode-seg[data-mode="table"]');
      return { bgImg: getComputedStyle(el).backgroundImage };
    });
    expect(seg.bgImg).toContain('rgb(14, 107, 65)');
    // 文字色はトランジション（0.15s）で変わるため、落ち着くまで待って判定する
    await expect.poll(() => page.evaluate(() =>
      getComputedStyle(document.querySelector('.mode-seg[data-mode="table"]')).color
    )).toBe('rgb(255, 255, 255)');
  });

  test('カラースイッチで18色を循環し、表の枠色が連動する', async ({ page }) => {
    const names = ['赤', '青', '黄色', '緑', '水色', '茶色', '赤紫', 'ベージュ', '藤色', 'ピンク', '黄緑', 'カーキ', 'すみれ色', '青紫', '焦茶色', '銀色', '桜色', '白'];
    for (const name of names) {
      await page.click('#btn-color-next');
      await expect(page.locator('#color-name')).toHaveText(name);
    }
    // 一周して白に戻ったあと、もう1回で赤。
    // 枠色（--frame）が赤の色に連動していること
    await page.click('#btn-color-next');
    const m = await page.evaluate(() => ({
      cls: document.body.className,
      frame: getComputedStyle(document.body).getPropertyValue('--frame').trim(),
    }));
    expect(m.cls).toContain('t-red');
    expect(m.frame).toBe('#8c2f1d');
    // 前ボタンで白に戻り、前後のドットが隣の色を示すこと
    await page.click('#btn-color-prev');
    await expect(page.locator('#color-name')).toHaveText('白');
    // エリア拡張：スイッチ右半分（色名の上）を押しても次へ、左半分で前へ戻ること
    const swb = await page.locator('#color-switch').boundingBox();
    await page.mouse.click(swb.x + swb.width * 0.62, swb.y + swb.height / 2);
    await expect(page.locator('#color-name')).toHaveText('赤');
    await page.mouse.click(swb.x + swb.width * 0.38, swb.y + swb.height / 2);
    await expect(page.locator('#color-name')).toHaveText('白');
    const dots = await page.evaluate(() => ({
      prev: document.getElementById('cs-dot-prev').style.background,
      next: document.getElementById('cs-dot-next').style.background,
    }));
    expect(dots.prev).toContain('214, 133, 173'); // 桜色 #d685ad
    expect(dots.next).toContain('226, 96, 63');  // 赤 #e2603f
  });

  test('全18色でカラースイッチと切上げスイッチの配色が一致する（点検フォロー）', async ({ page }) => {
    await page.goto(APP_URL);
    const readPair = () => page.evaluate(() => {
      const pick = (sel) => {
        const cs = getComputedStyle(document.querySelector(sel));
        return [cs.backgroundImage, cs.borderColor, cs.color].join('|');
      };
      return [pick('.color-switch'), pick('#btn-mangan')];
    });
    for (let i = 0; i < 18; i++) {
      // 色切替のトランジションが落ち着くまで、両スイッチの一致をポーリングする
      await expect.poll(async () => {
        const [a, b] = await readPair();
        return a === b;
      }, { timeout: 3000 }).toBe(true);
      await page.click('#btn-color-next');
    }
    await expect(page.locator('#color-name')).toHaveText('白');
  });

  test('筐体カラーと内訳が再読み込み後も保持される（#59）', async ({ page }) => {
    await page.goto(APP_URL);
    for (let i = 0; i < 8; i++) await page.click('#btn-color-next');
    await expect(page.locator('#color-name')).toHaveText('ベージュ');
    await page.click('#btn-breakdown');
    await expect(page.locator('#breakdown-btn-text')).toHaveText('OFF');
    await page.reload();
    await expect(page.locator('#color-name')).toHaveText('ベージュ');
    await expect(page.locator('body')).toHaveClass(/t-beige/);
    await expect(page.locator('#breakdown-btn-text')).toHaveText('OFF');
    // 内訳を戻し、色も白に戻せば、再読み込み後もその状態で開く
    await page.click('#btn-breakdown');
    await page.click('#btn-color-prev');
    for (let i = 0; i < 7; i++) await page.click('#btn-color-prev');
    await expect(page.locator('#color-name')).toHaveText('白');
    await page.reload();
    await expect(page.locator('#color-name')).toHaveText('白');
    await expect(page.locator('#breakdown-btn-text')).toHaveText('ON');
  });

  test('保存値が不正なら白＋内訳ON＋満貫切上げONで開く（#59・#43）', async ({ page }) => {
    await page.addInitScript(() => {
      try {
        localStorage.setItem('msc.color', 'bogus');
        localStorage.setItem('msc.breakdown', 'x');
        localStorage.setItem('msc.kiriage', 'x');
      } catch (e) { /* noop */ }
    });
    await page.goto(APP_URL);
    await expect(page.locator('#color-name')).toHaveText('白');
    await expect(page.locator('body')).toHaveClass(/t-white/);
    await expect(page.locator('#breakdown-btn-text')).toHaveText('ON');
    await expect(page.locator('#mangan-btn-text')).toHaveText('ON');
  });

});

test.describe('早見表の全セル照合（#110）', () => {
  // 期待値は groups.json の536パターン（切上げOFF）から導く。
  // アプリの計算ロジックは使わない。論理的にあり得ない組み合わせ
  // （20符ロン、20/25/110符×1翻）は「—」が正しい表記。
  const groups = JSON.parse(fs.readFileSync(new URL('./groups.json', import.meta.url), 'utf8'));
  const cases = Object.values(groups).flat();
  const find = (dealer, tsumo, fu, han) =>
    cases.find((c) => c.dealer === dealer && c.tsumo === tsumo && c.fu === fu && c.han === han);

  function expectedCell(dealer, fu, han) {
    if (han === 1 && [20, 25, 110].includes(fu)) return { ron: '—', tsumo: null };
    const ronCase = find(dealer, false, fu, han);
    const tsumoCase = find(dealer, true, fu, han);
    // 20符は平和ツモのみ。ロンでは30符になるためロン側は「—」
    const ron = fu === 20 ? '—' : (ronCase.name === '満貫' ? '満貫' : fmt(ronCase.total));
    const tsumo = dealer
      ? `(${fmt(tsumoCase.each)})`
      : `(${fmt(tsumoCase.fromChild)}/${fmt(tsumoCase.fromDealer)})`;
    return { ron, tsumo };
  }

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      try { localStorage.setItem('msc.kiriage', '0'); } catch (e) { /* noop */ }
    });
    await page.goto(APP_URL);
  });

  test('早見表4の全セル（広い表・分割表）が期待値と一致する', async ({ page }) => {
    const actual = await page.evaluate(() => {
      const cell = (td) => ({
        ron: td.querySelector('.ron')?.textContent.trim() ?? td.querySelector('.none')?.textContent.trim() ?? null,
        tsumo: td.querySelector('.tsumo')?.textContent.trim() ?? null,
      });
      const wide = [...document.querySelectorAll('#panel-table4 .score-wide tbody tr')].map((tr) => ({
        fu: parseInt(tr.querySelector('.fu-cell').textContent, 10),
        dealer: [3, 2, 1, 0].map((i) => cell(tr.children[i])), // 列は4翻→1翻
        child: [5, 6, 7, 8].map((i) => cell(tr.children[i])),
      }));
      const split = [...document.querySelectorAll('#panel-table4 .score-split .full-table')].map((table) => ({
        side: table.querySelector('.band-head').textContent.trim(),
        rows: [...table.querySelectorAll('tbody tr')].map((tr) => ({
          fu: parseInt(tr.querySelector('.fu-cell').textContent, 10),
          cells: [1, 2, 3, 4].map((i) => cell(tr.children[i])),
        })),
      }));
      return { wide, split };
    });

    const mismatches = [];
    const check = (where, dealer, fu, han, got) => {
      const want = expectedCell(dealer, fu, han);
      if (got.ron !== want.ron || got.tsumo !== want.tsumo) {
        mismatches.push(`${where} ${dealer ? '親' : '子'} ${fu}符${han}翻: 表示=${JSON.stringify(got)} 期待=${JSON.stringify(want)}`);
      }
    };
    for (const row of actual.wide) {
      row.dealer.forEach((got, i) => check('広い表', true, row.fu, i + 1, got));
      row.child.forEach((got, i) => check('広い表', false, row.fu, i + 1, got));
    }
    for (const table of actual.split) {
      const dealer = table.side === '親';
      for (const row of table.rows) {
        row.cells.forEach((got, i) => check('分割表', dealer, row.fu, i + 1, got));
      }
    }
    expect(mismatches).toEqual([]);
  });

  test('早見表5の全セル（広い表・分割表）が期待値と一致する', async ({ page }) => {
    const actual = await page.evaluate(() => {
      const cell = (td) => ({
        ron: td.querySelector('.ron')?.textContent.trim() ?? null,
        tsumo: td.querySelector('.tsumo')?.textContent.trim() ?? null,
      });
      const wide = [...document.querySelectorAll('#panel-table5 .score-wide tbody tr')].map((tr) => ({
        name: tr.querySelector('.fu-cell').textContent.trim(),
        dealer: cell(tr.children[0]),
        child: cell(tr.children[2]),
      }));
      const split = [...document.querySelectorAll('#panel-table5 .score-split .full-table')].map((table) => ({
        side: table.querySelector('.band-head').textContent.trim(),
        rows: [...table.querySelectorAll('tbody tr')].map((tr) => ({
          name: tr.querySelector('.fu-cell').textContent.trim(),
          ron: tr.children[1].textContent.trim(),
          tsumo: tr.children[2].textContent.trim(),
        })),
      }));
      return { wide, split };
    });

    // 役名ごとの代表翻（満貫5・跳満6・倍満8・三倍満11・数え役満13）で
    // groups.json から期待値を引く。符は30符で代表させる。
    const hanOf = { '満貫': 5, '跳満': 6, '倍満': 8, '三倍満': 11, '数え役満': 13 };
    const mismatches = [];
    for (const row of actual.wide) {
      const han = hanOf[row.name];
      const dRon = find(true, false, 30, han);
      const dTsumo = find(true, true, 30, han);
      const cRon = find(false, false, 30, han);
      const cTsumo = find(false, true, 30, han);
      const wantDealer = { ron: fmt(dRon.total), tsumo: `(${fmt(dTsumo.each)})` };
      const wantChild = { ron: fmt(cRon.total), tsumo: `(${fmt(cTsumo.fromChild)}/${fmt(cTsumo.fromDealer)})` };
      if (JSON.stringify(row.dealer) !== JSON.stringify(wantDealer)) {
        mismatches.push(`広い表 親 ${row.name}: 表示=${JSON.stringify(row.dealer)} 期待=${JSON.stringify(wantDealer)}`);
      }
      if (JSON.stringify(row.child) !== JSON.stringify(wantChild)) {
        mismatches.push(`広い表 子 ${row.name}: 表示=${JSON.stringify(row.child)} 期待=${JSON.stringify(wantChild)}`);
      }
    }
    for (const table of actual.split) {
      const dealer = table.side === '親';
      for (const row of table.rows) {
        const han = hanOf[row.name];
        const ronCase = find(dealer, false, 30, han);
        const tsumoCase = find(dealer, true, 30, han);
        const wantRon = fmt(ronCase.total);
        const wantTsumo = dealer
          ? `${fmt(tsumoCase.each)}オール`
          : `${fmt(tsumoCase.fromChild)}/${fmt(tsumoCase.fromDealer)}`;
        if (row.ron !== wantRon || row.tsumo !== wantTsumo) {
          mismatches.push(`分割表 ${table.side} ${row.name}: 表示=${row.ron}/${row.tsumo} 期待=${wantRon}/${wantTsumo}`);
        }
      }
    }
    expect(mismatches).toEqual([]);
  });
});

test.describe('内訳の矢印タグ表示条件（#110）', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(APP_URL);
  });

  test('満貫頭打ち（40符4翻）では矢印と「上限」タグが出る', async ({ page }) => {
    await select(page, { dealer: false, tsumo: false, fu: 40, han: 4 });
    await expect(page.locator('#bd-common')).toContainText('2,560 → 2,000');
    await expect(page.locator('#bd-common .bd-tag')).toHaveText('上限');
  });

  test('切上げ満貫（30符4翻・切上げON）では矢印と「満貫切上げ」タグが出る', async ({ page }) => {
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 4 });
    await expect(page.locator('#mangan-btn-text')).toHaveText('ON');
    await expect(page.locator('#bd-common')).toContainText('1,920 → 2,000');
    await expect(page.locator('#bd-common .bd-tag')).toHaveText('満貫切上げ');
  });

  test('通常の点数（30符3翻）では矢印もタグも出ない', async ({ page }) => {
    await select(page, { dealer: false, tsumo: false, fu: 30, han: 3 });
    await expect(page.locator('#bd-common')).toContainText('基本点: 30 × 2(3+2) = 960');
    await expect(page.locator('#bd-common')).not.toContainText('→');
    await expect(page.locator('#bd-common .bd-tag')).toHaveCount(0);
  });
});

test.describe('メモ帳の初期状態（#110）', () => {
  test('初期状態の順位は全員「―」である', async ({ page }) => {
    await page.goto(APP_URL);
    for (let p = 0; p < 4; p++) {
      await expect(page.locator(`#score-rank-${p}`)).toHaveText('―');
    }
  });
});

test.describe('v1.0.0判定テスト不具合修正（#116）', () => {
  test('ボタン類は touch-action: manipulation で連打拡大を抑止する', async ({ page }) => {
    await page.goto(APP_URL);
    const actions = await page.evaluate(() =>
      ['#btn-clear', '#fu-chips button', '.mode-seg', '#btn-color-next'].map((sel) =>
        getComputedStyle(document.querySelector(sel)).touchAction));
    expect(actions).toEqual(['manipulation', 'manipulation', 'manipulation', 'manipulation']);
  });

  test('PDF印刷では行が増えて内部スクロールしていてもシート全体が出る', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(APP_URL);
    await page.locator('[data-mode="score"]').click();
    await page.evaluate(() => {
      const btn = document.getElementById('btn-score-add-row');
      for (let i = 0; i < 25; i++) btn.click();
      document.querySelector('.score-area').scrollTop = 600;
    });
    await page.emulateMedia({ media: 'print' });
    const m = await page.evaluate(() => {
      document.body.classList.add('printing-sheet');
      const area = document.querySelector('.score-area');
      const rows = document.querySelectorAll('#score-rows tr');
      const first = rows[0].getBoundingClientRect();
      const last = rows[rows.length - 1].getBoundingClientRect();
      return {
        pos: getComputedStyle(area).position,
        overflow: getComputedStyle(area).overflowY,
        rowCount: rows.length,
        span: last.bottom - first.top,
        areaH: area.getBoundingClientRect().height,
      };
    });
    expect(m.pos).toBe('static');
    expect(m.overflow).toBe('visible');
    expect(m.rowCount).toBe(35);
    // 全行が印刷レイアウトの高さに収まっている（スクロール位置で切れない）
    expect(m.span).toBeLessThanOrEqual(m.areaH);
    expect(m.span).toBeGreaterThan(800);
  });

  test('低背・狭幅でも53行ツールチップが画面内に収まり、計器ボタンの文字が欠けない', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 500 });
    await page.goto(APP_URL);
    const segs = await page.evaluate(() =>
      [...document.querySelectorAll('.mode-seg')].map((e) => e.scrollWidth - e.clientWidth));
    expect(Math.max(...segs)).toBeLessThanOrEqual(0);
    await page.locator('[data-mode="score"]').click();
    await page.evaluate(() => {
      const btn = document.getElementById('btn-score-add-row');
      for (let i = 0; i < 60; i++) btn.click();
    });
    await page.locator('#score-add-wrap').hover();
    await expect(page.locator('#tip-score-max-rows')).toBeVisible();
    const m = await page.evaluate(() => {
      const tip = document.getElementById('tip-score-max-rows').getBoundingClientRect();
      return { left: tip.left, right: tip.right, top: tip.top, vw: window.innerWidth };
    });
    expect(m.left).toBeGreaterThanOrEqual(0);
    expect(m.right).toBeLessThanOrEqual(m.vw);
    expect(m.top).toBeGreaterThanOrEqual(0);
  });

  test('キーボード表示中、最終行のセル下端が見える位置まで持ち上がる', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(APP_URL);
    await page.locator('[data-mode="score"]').click();
    // キーボードでビューポートが縮んだ状態を再現する
    await page.setViewportSize({ width: 390, height: 500 });
    await expect.poll(() => page.evaluate(() => window.visualViewport.height)).toBe(500);
    await page.evaluate(() => { document.querySelector('.score-area').scrollTop = 0; });
    await page.locator('.score-cell[data-row="9"][data-player="0"]').click();
    await expect.poll(async () => page.evaluate(() => {
      const el = document.querySelector('.score-cell[data-row="9"][data-player="0"]');
      return el.getBoundingClientRect().bottom;
    }), { timeout: 3000 }).toBeLessThanOrEqual(420 - 8);
    // 持ち上げ用の余白は padding ではなく実要素（スペーサー）で確保する
    // （iOS Safari はスクロール容器の padding-bottom をスクロール可能
    // 範囲に含めないことがあるため。Issue #116 再修正）
    await expect.poll(() => page.evaluate(() =>
      document.getElementById('score-comfort-spacer').offsetHeight),
      { timeout: 3000 }).toBeGreaterThan(0);
  });

  test('iOSのパン（offsetTopあり）でも最終行が可視域まで持ち上がる', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(APP_URL);
    await page.locator('[data-mode="score"]').click();
    await page.evaluate(() => { document.querySelector('.score-area').scrollTop = 0; });
    // iOS Safari のキーボード表示を再現する：レイアウトビューポート
    // （innerHeight）は変わらず、visualViewport だけ縮んでパンする。
    // getBoundingClientRect はビジュアルビューポート基準なので、
    // offsetTop を足して可視域を見積もると持ち上げが起きなかった
    // （Issue #116 3回目）
    await page.evaluate(() => {
      Object.defineProperty(window, 'visualViewport', {
        configurable: true,
        value: { height: 420, offsetTop: 320, addEventListener: () => {} },
      });
    });
    await page.locator('.score-cell[data-row="9"][data-player="0"]').click();
    await expect.poll(async () => page.evaluate(() => {
      const el = document.querySelector('.score-cell[data-row="9"][data-player="0"]');
      return el.getBoundingClientRect().bottom;
    }), { timeout: 3000 }).toBeLessThanOrEqual(420 - 8);
    // キーボード検出も innerHeight との差で効き、入力中表示になる
    await expect.poll(() => page.evaluate(() =>
      document.body.classList.contains('sheet-editing')),
      { timeout: 3000 }).toBe(true);
  });
});

test.describe('v1.0.0判定テスト要望対応（#117）', () => {
  const cell = (page, row, player) =>
    page.locator(`.score-cell[data-row="${row}"][data-player="${player}"]`);

  test('押せないボタンはおみくじ中と同じグレーアウトになる', async ({ page }) => {
    await page.goto(APP_URL);
    await page.click('#btn-child');
    await page.click('#btn-ron');
    const style = await page.evaluate(() => {
      const cs = getComputedStyle(document.querySelector('#fu-chips button[data-fu="20"]'));
      return { opacity: cs.opacity, filter: cs.filter };
    });
    expect(style.opacity).toBe('0.45');
    expect(style.filter).toContain('grayscale');
  });

  test('狭幅でも親の数え役満ツモが1行に収まる', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(APP_URL);
    await page.locator('[data-mode="table"]').click();
    const m = await page.evaluate(() => {
      const els = [...document.querySelectorAll('#panel-table5 .ron')]
        .filter((e) => e.textContent.includes('16,000オール'));
      return els.map((e) => ({ sw: e.scrollWidth, cw: e.clientWidth, h: e.getBoundingClientRect().height }));
    });
    expect(m.length).toBeGreaterThan(0);
    for (const x of m) expect(x.sw).toBeLessThanOrEqual(x.cw + 1);
  });

  test('低背で計算パネルを開き直すと最上部が表示される', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 400 });
    await page.goto(APP_URL);
    await select(page, { dealer: true, tsumo: false, fu: 30, han: 3 });
    await page.evaluate(() => { document.querySelector('.panel-input').scrollTop = 200; });
    await page.locator('#low-panel-bar').click();
    const top = await page.evaluate(() => document.querySelector('.panel-input').scrollTop);
    expect(top).toBe(0);
  });

  test('プレイヤー名のEnter/Esc/矢印と、ボタンのEscフォーカスアウト', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(APP_URL);
    await page.locator('[data-mode="score"]').click();
    await page.locator('#score-name-0').click();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#score-name-1')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(cell(page, 0, 1)).toBeFocused();
    await page.locator('#score-name-0').click();
    await page.keyboard.press('Enter');
    await expect(page.locator('#score-name-0')).not.toBeFocused();
    await page.locator('#btn-score-add-row').focus();
    await page.keyboard.press('Escape');
    await expect(page.locator('#btn-score-add-row')).not.toBeFocused();
  });

  test('スコア入力中に別セルを押すとフォーカスアウトだけになる', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(APP_URL);
    await page.locator('[data-mode="score"]').click();
    await cell(page, 0, 0).click();
    await expect(cell(page, 0, 0)).toBeFocused();
    await cell(page, 0, 1).click();
    await expect(cell(page, 0, 1)).not.toBeFocused();
    await cell(page, 0, 1).click();
    await expect(cell(page, 0, 1)).toBeFocused();
  });

  test('狭幅で既定のプレイヤー名が見切れず、スコア欄は16pxを維持する', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(APP_URL);
    await page.locator('[data-mode="score"]').click();
    const m = await page.evaluate(() => {
      const name = document.getElementById('score-name-0');
      return {
        sw: name.scrollWidth, cw: name.clientWidth,
        cellFs: getComputedStyle(document.querySelector('.score-cell')).fontSize,
        totalFs: getComputedStyle(document.getElementById('score-total-0')).fontSize,
      };
    });
    expect(m.sw).toBeLessThanOrEqual(m.cw + 1);
    expect(m.cellFs).toBe('16px'); // iOS自動拡大防止のためスマホでは16px維持
  });

  test('最初に0を入力した行は誰もハイライトされない', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(APP_URL);
    await page.locator('[data-mode="score"]').click();
    await cell(page, 0, 0).fill('0');
    const highlighted = await page.evaluate(() =>
      document.querySelectorAll('#score-rows tr:first-child td.score-first').length);
    expect(highlighted).toBe(0);
  });
});

test.describe('ファビコン（Dev/Prod切替）', () => {
  test('パスでDevは和葉、ProdはKTNのGitHubアイコンになる', async ({ page }) => {
    const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    await page.route('https://example.test/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: html }));
    await page.goto('https://example.test/mahjong-score-calculator-app/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#favicon')).toHaveAttribute('href', 'https://github.com/alwayskazuhamuse-boop.png');
    await expect(page.locator('#apple-touch-icon')).toHaveAttribute('href', 'https://github.com/alwayskazuhamuse-boop.png');
    await page.goto('https://example.test/mahjong-score-calculator/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#favicon')).toHaveAttribute('href', 'https://github.com/Rktn1028.png');
    await expect(page.locator('#apple-touch-icon')).toHaveAttribute('href', 'https://github.com/Rktn1028.png');
  });
});

test.describe('OGP（リンクプレビュー）', () => {
  test('OGPメタタグが揃っている', async ({ page }) => {
    await page.goto(APP_URL);
    const meta = async (sel) => page.locator(sel).getAttribute('content');
    expect(await meta('meta[property="og:title"]')).toBe('麻雀の点数計算アプリ');
    expect(await meta('meta[property="og:description"]')).toBe('麻雀の点数を符と翻数から計算するアプリ');
    expect(await meta('meta[property="og:type"]')).toBe('website');
    expect(await meta('meta[property="og:url"]')).toBe('https://rktn1028.github.io/mahjong-score-calculator/');
    expect(await meta('meta[property="og:image"]')).toBe('https://rktn1028.github.io/mahjong-score-calculator/ogp.png');
    expect(await meta('meta[name="twitter:card"]')).toBe('summary_large_image');
  });
});

test.describe('フッターのバージョン表記', () => {
  test('フッターにバージョンが表示される', async ({ page }) => {
    await page.goto(APP_URL);
    await expect(page.locator('.page-foot')).toHaveText('© 2026 R.KTN — Built with Muse / v1.0.0');
    await expect(page.locator('#app-version')).toHaveText(/^v\d+\.\d+\.\d+$/);
  });
});
