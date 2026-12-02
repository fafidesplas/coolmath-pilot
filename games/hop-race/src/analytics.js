/*
    HOP RACE - GameAnalytics (GDD §11). The SDK (dist/gameanalytics.min.js, v5.1.0, MIT) loads before this file.
    Events are sent only on coolmathgames.com, or anywhere with ?ga in the URL (to test against the dashboard),
    and only once HR_GA in src/config.js has keys. Off Coolmath, and always with ?ga, every event is also logged
    to the console as [GA]. Call sites use hrGaProgress and hrGaDesign; nothing else touches the SDK.
*/

'use strict';

const HR_GA_FORCE = /[?&]ga\b/.test(location.search);
const HR_GA_LIVE  = HR_GA_FORCE || /(^|\.)coolmathgames\.com$/i.test(location.hostname);
const HR_GA_LOG   = HR_GA_FORCE || !HR_GA_LIVE;
let   hrGaSdk     = null;   // gameanalytics.GameAnalytics once initialized

function hrGaInit()
{
    const ga = window.gameanalytics?.GameAnalytics;
    if (!HR_GA_LIVE || !ga || !HR_GA.gameKey || !HR_GA.secretKey) return;
    try
    {
        ga.setEnabledInfoLog(HR_GA_FORCE);
        ga.configureBuild(HR_GA.build);
        ga.initialize(HR_GA.gameKey, HR_GA.secretKey);
        hrGaSdk = ga;
        // the SDK only handles unload; end and resume the session when the tab is hidden and shown
        document.addEventListener('visibilitychange', () => document.hidden ? ga.onStop() : ga.onResume());
    }
    catch (e) { console.warn('[GA] init failed', e); }
}

// kind: 'progression' (id 'Start:world01:level05') | 'design' (id 'medal:gold'); value: a number or undefined
function hrGaSend(kind, id, value)
{
    if (HR_GA_LOG) console.log('[GA]', kind, id, value === undefined ? '' : value);
    if (!hrGaSdk) return;
    try
    {
        const v = value === undefined ? undefined : Math.round(value);
        if (kind == 'progression')   // the SDK sends a score only when it is a number
        {
            const [status, world, level] = id.split(':');
            hrGaSdk.addProgressionEvent(gameanalytics.EGAProgressionStatus[status], world, level, '', v);
        }
        else hrGaSdk.addDesignEvent(id, v);
    }
    catch (e) { console.warn('[GA] send failed', kind, id, e); }
}

// status: 'Start' | 'Complete' | 'Fail'
function hrGaProgress(status, worldIndex, levelIndex, value)
{
    const level = 'level' + String(levelIndex + 1).padStart(2, '0');
    hrGaSend('progression', `${status}:${HR_WORLDS[worldIndex].ga}:${level}`, value);
}

function hrGaDesign(id, value) { hrGaSend('design', id, value); }

hrGaInit();
