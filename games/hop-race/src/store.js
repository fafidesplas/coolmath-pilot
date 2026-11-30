/*
    HOP RACE - cosmetics store (scaffolding). A catalog of items, a coin balance and owned items in the
    save, buy and equip, and coins from a rewarded ad. The store screen's grid scrolls (src/ui.js). The hat art is in src/hats.js. P1 and P2 each pick
    their own hat with their own cursor in the grid (hrStoreCursor): P1 moves with WASD and picks with Space, P2 with
    the arrow keys and Enter; the mouse and touch pick for P1.
    The catalog is 26 hats (GDD §7's 8, with a football helmet for the propeller, and 15 more) with placeholder prices.
    The moustache is a "hat" too: one item is worn at a time.
    Economy (GDD §7): coins come from medals (src/medals.js: 25 bronze, +50 silver, +75 gold, once per level), from
    every finish (5, replays too) and from rewarded ads (50 in the store, or 3x a finish's coins on the level complete screen); hats are the only thing to spend them on. hrEconReport() in the console prints the budget.
*/

'use strict';

const HR_STORE = [
    {id: 'cap',       kind: 'hat', name: 'Cap',          price: 50},
    {id: 'beanie',    kind: 'hat', name: 'Beanie',       price: 75},
    {id: 'party',     kind: 'hat', name: 'Party Hat',    price: 100},
    {id: 'chef',      kind: 'hat', name: 'Chef Hat',     price: 125},
    {id: 'football',  kind: 'hat', name: 'Football',     price: 150},
    {id: 'beret',     kind: 'hat', name: 'Beret',        price: 150},
    {id: 'grad',      kind: 'hat', name: 'Grad Cap',     price: 150},
    {id: 'elf',       kind: 'hat', name: 'Elf Hat',      price: 175},
    {id: 'cowboy',    kind: 'hat', name: 'Cowboy Hat',   price: 175},
    {id: 'tophat',    kind: 'hat', name: 'Top Hat',      price: 200},
    {id: 'bowler',    kind: 'hat', name: 'Bowler Hat',   price: 200},
    {id: 'pilot',     kind: 'hat', name: 'Pilot Cap',    price: 225},
    {id: 'pirate',    kind: 'hat', name: 'Pirate Hat',   price: 250},
    {id: 'bunny',     kind: 'hat', name: 'Bunny Ears',   price: 250},
    {id: 'mustache',  kind: 'hat', name: 'Mustache',     price: 275},
    {id: 'racer',     kind: 'hat', name: 'Race Helmet', price: 300},
    {id: 'viking',    kind: 'hat', name: 'Viking Horns', price: 300},
    {id: 'ninja',     kind: 'hat', name: 'Ninja Mask',   price: 325},
    {id: 'jester',    kind: 'hat', name: 'Jester Hat',   price: 325},
    {id: 'wizard',    kind: 'hat', name: 'Wizard Hat',   price: 350},
    {id: 'spartan',   kind: 'hat', name: 'Spartan',     price: 375},
    {id: 'diver',     kind: 'hat', name: 'Diver',        price: 400},
    {id: 'crown',     kind: 'hat', name: 'Crown',        price: 400},
    {id: 'astronaut', kind: 'hat', name: 'Astronaut',    price: 425},
    {id: 'salakot',   kind: 'hat', name: 'Salakot',      price: 450},
    {id: 'halo',      kind: 'hat', name: 'Halo',         price: 500},
];

const HR_STORE_AD_COINS = 50;   // coins for watching a rewarded ad
let hrStoreGotT = -9;            // timeReal of the last ad reward, for the "+50" pop

// "Watch an ad" in the store: Coolmath's rewarded ad (src/cmg.js), then the coins
function hrStoreWatchAd()
{
    hrCmgRewardAd(() =>
    {
        hrStoreAddCoins(HR_STORE_AD_COINS);
        hrStoreGotT = timeReal;
        hrSfx.star.play();
        hrGaDesign('store:ad:reward', HR_STORE_AD_COINS);
    });
}

// "Watch an ad: 3x coins" on the level complete screen: the same rewarded ad, then twice this finish's coins
// again (the finish and any first-time medal), once per finish. The screen's buttons then skip their midroll
const HR_FINISH_AD_MULT = 3;

function hrFinishCanTriple() { return hrScreen == 'complete' && !!hrResult?.coins && !hrResult.tripled && hrCmgCanReward(); }

function hrFinishWatchAd()
{
    const r = hrResult;
    if (!hrFinishCanTriple()) return;
    hrCmgRewardAd(() =>
    {
        if (r.tripled) return;
        const extra = r.coins * (HR_FINISH_AD_MULT - 1);
        r.tripled = true;
        r.coins += extra;
        r.tripleT = hrScreenT;
        hrStoreAddCoins(extra);
        hrSfx.star.play();
        hrGaDesign('store:ad:triple', extra);
        if (hrScreen == 'complete') hrFocus = hrUiButtons().findIndex(b => b.focus);   // the ad button is gone: back to Next
    });
}

// each player's cursor in the store: a tile index, or HR_STORE.length for the ad button under the grid
const hrStoreCursor = {p1: 0, p2: 0};

// when the store opens, each cursor starts on the hat that player wears, or P1 top left and P2 top right
function hrStoreCursorReset(cols)
{
    for (const [player, start] of [['p1', 0], ['p2', min(cols, HR_STORE.length) - 1]])
    {
        const worn = HR_STORE.findIndex(it => hrStoreEquipped(it.id, player));
        hrStoreCursor[player] = worn >= 0 ? worn : start;
    }
}

function hrStoreColor(player) { return player == 'p2' ? HR_RED : HR_BLUE; }   // the player's body color (src/player.js)
function hrStoreItem(id) { return HR_STORE.find(it => it.id == id); }
function hrStoreOwned(id) { return hrSave.owned.includes(id); }
function hrStoreEquipped(id, player = 'p1') { return hrSave.hats[player] == id; }
function hrStoreCanBuy(id) { const it = hrStoreItem(id); return !!it && !hrStoreOwned(id) && hrSave.coins >= it.price; }

function hrStoreAddCoins(n)
{
    hrSave.coins = max(0, hrSave.coins + n);
    hrSaveWrite();
}

function hrStoreBuy(id)
{
    if (!hrStoreCanBuy(id)) return false;
    hrSave.coins -= hrStoreItem(id).price;
    hrSave.owned.push(id);
    hrSaveWrite();
    hrGaDesign('store:buy:' + id, hrStoreItem(id).price);
    return true;
}

// put an owned item on a player, or take it off if they already wear it
function hrStoreEquip(id, player = 'p1')
{
    if (!hrStoreOwned(id)) return;
    hrSave.hats[player] = hrSave.hats[player] == id ? null : id;
    hrSaveWrite();
}

// a store tile was picked: equip what you own, buy what you can afford, on that player. A hat bought once can be
// worn by both players
function hrStorePick(id, player = 'p1')
{
    if (hrStoreOwned(id)) hrStoreEquip(id, player);
    else if (hrStoreBuy(id)) hrStoreEquip(id, player);
}

// the economy at a glance, for tuning prices against rewards: type hrEconReport() in the console
function hrEconReport()
{
    let levels = 0, timed = 0, earned = 0;
    for (let w = 0; w < HR_WORLDS.length; w++)
        for (const l of hrLevelsOf(w, false))
        {
            levels++;
            timed += !!hrMedalTimes(l.id);
            for (let m = 1; m <= hrSaveLevel(l.id).medal; m++) earned += HR_MEDALS[m].coins;
        }
    const [bronze, silver, gold] = [1, 2, 3].map(m => HR_MEDALS[m].coins);
    const prices = HR_STORE.map(it => it.price).sort((a, b) => a - b), total = prices.reduce((a, b) => a + b, 0);
    const buys = coins => { let n = 0; for (const p of prices) if ((coins -= p) >= 0) n++; return n; };   // cheapest first
    const row = (label, coins) => ({supply: label, coins, hats: `${buys(coins)}/${prices.length}`});
    const now = levels * bronze + timed * (silver + gold), v1 = 40 * (bronze + silver + gold);
    console.table([
        row(`all bronze (${levels} levels live)`, levels * bronze),
        row(`all silver (${timed} levels with target times)`, levels * bronze + timed * silver),
        row('all gold', now),
        row('all gold at v1 (40 levels, all with target times)', v1),
        row('this save: paid by medals so far', earned),
    ]);
    const rest = max(0, total - now);
    console.log(`Catalog: ${prices.length} items, ${total} coins. All gold now pays ${now}; the other ${rest} is ` +
        `${Math.ceil(rest / HR_FINISH_COINS)} finishes at ${HR_FINISH_COINS} coins or ${Math.ceil(rest / HR_STORE_AD_COINS)} rewarded ads at ${HR_STORE_AD_COINS}.`);
}
