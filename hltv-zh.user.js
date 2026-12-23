// ==UserScript==
// @name         HLTV 中文汉化 + 去广告 - HLTV.org 简体中文翻译（菜单 + 新闻论坛机翻）
// @name:en      HLTV Chinese + AdBlock - Simplified Chinese translation for HLTV.org
// @namespace    https://github.com/CamarilloG/hltv-zh
// @version      0.3.4
// @description  HLTV.org 中文版：菜单、标签、按钮、地区国家、日期时间全部汉化，新闻标题、正文、论坛帖子用必应翻译自动机翻；战队、选手、赛事名与 CS2 术语（Major、IGL、VRS、Rating）保留英文；顺带清除博彩广告、赔率、赞助横幅与导航「博彩」菜单。机翻、去广告与缓存清理均可在油猴菜单一键操作
// @description:en Translate HLTV.org into Simplified Chinese: menus, tabs, countries, dates, plus Bing machine translation for news and forum posts. Team, player and event names and CS2 terms stay in English. Also removes betting ads, odds and sponsor banners.
// @author       CamarilloG
// @license      MIT
// @homepageURL  https://github.com/CamarilloG/hltv-zh
// @supportURL   https://github.com/CamarilloG/hltv-zh/issues
// @icon         data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='12' fill='%232d6da3'/%3E%3Ctext x='32' y='28' text-anchor='middle' font-family='Arial,sans-serif' font-size='18' font-weight='700' fill='%23ffffff'%3EHLTV%3C/text%3E%3Ctext x='32' y='52' text-anchor='middle' font-family='sans-serif' font-size='22' font-weight='700' fill='%23ffd166'%3E%E4%B8%AD%3C/text%3E%3C/svg%3E
// @match        https://www.hltv.org/*
// @match        https://hltv.org/*
// @noframes
// @run-at       document-start
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_registerMenuCommand
// @connect      bing.com
// ==/UserScript==

(function () {
  'use strict';

  // ===================== 共享存储、缓存键与油猴菜单 =====================
  const gmGet = (k, d) => (typeof GM_getValue === 'function' ? GM_getValue(k, d) : d);
  const gmSet = (k, v) => { if (typeof GM_setValue === 'function') GM_setValue(k, v); };
  const gmDel = (k) => {
    if (typeof GM_deleteValue === 'function') GM_deleteValue(k);
    else if (typeof GM_setValue === 'function') GM_setValue(k, null);
  };

  const CACHE_PREFIX = 'mtcache_v3_';
  const CACHE_BUCKETS = 16;
  const LEGACY_CACHE_KEYS = ['mtcache_v1', 'mtcache_v2'];
  const bucketKey = (idx) => `${CACHE_PREFIX}${idx.toString(16)}`;

  // 供运行时主引擎挂载的缓存清理回调（点击「清空翻译缓存」时同步清空内存态）
  let onClearCacheHook = null;

  function clearAllTranslationCache() {
    if (typeof onClearCacheHook === 'function') onClearCacheHook();
    for (let i = 0; i < CACHE_BUCKETS; i++) gmDel(bucketKey(i));
    for (const k of LEGACY_CACHE_KEYS) gmDel(k);
  }

  // 清理旧版整块缓存键，避免占用存储配额。
  for (const k of LEGACY_CACHE_KEYS) {
    if (gmGet(k, null) != null) gmDel(k);
  }

  const AD_ON = gmGet('adblock', true);
  const MT_ON = gmGet('mt', true);

  // 在脚本早期统一注册全部 3 个油猴菜单项，避免加载中断导致菜单缺失。
  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand(`去广告：${AD_ON ? '已开启（点击关闭）' : '已关闭（点击开启）'}`, () => {
      gmSet('adblock', !AD_ON);
      location.reload();
    });
    GM_registerMenuCommand(`机器翻译：${MT_ON ? '已开启（点击关闭）' : '已关闭（点击开启）'}`, () => {
      gmSet('mt', !MT_ON);
      location.reload();
    });
    GM_registerMenuCommand('清空翻译缓存', () => {
      clearAllTranslationCache();
      location.reload();
    });
  }

  // ===================== 去广告引擎（document-start） =====================
  // 博彩广告框、整页背景广告、赔率、赞助横幅与赞助外链、导航「博彩」菜单（页脚不动）。
  // 在 document-start 运行：body 一出现就清掉整页背景广告，赶在首次绘制和 HLTV 绑定背景点击跳转之前。
  const AD_LINK = 'a[rel~="nofollow"][href*="/out2/"]';
  let hideAdShells = null;
  let detachEarlyAdObserver = null;

  if (AD_ON) {
    // :has() 不能嵌套，规则分开写：单条选择器不合法时浏览器会丢掉整条规则。
    const AD_CSS = [
      '.bg-sidebar', '.mobiletop.centered-placement',
      '.yabo-firstcol-box', '.world-ranking-banner', '.presented-by-row',
      '#betting', '.betting-section', '.match-fixtures',
      'a.match-btn.match-analytics-btn',
      'a.match-btn[href^="/betting/"]',
      `${AD_LINK}:has(> img):not(footer *)`,
      '.navcon .nav-item:has(> a.nav-link[href*="/betting"])',
      '#navBarSmartphone .nav-item:has(> a[href*="/betting"])',
      '.navbar-smartphone .nav-item:has(> a[href*="/betting"])',
      '#navBarSmartphone a[href*="/betting"]',
      '.navbar-smartphone a[href*="/betting"]',
    ];
    const style = document.createElement('style');
    style.textContent = AD_CSS.map((sel) => `${sel} { display: none !important; }`).join('\n')
      + '\nbody { background-image: none !important; cursor: auto !important; }';

    // 整页背景广告写在 body 的 style 属性里且带 !important（样式表压不过），并用 data-href 把 body 变成跳转链接。
    // 保留 v0.3.1 既定行为：无条件清除 body 内联背景声明以维持原生黑底，但仅在存在待清属性时写 DOM 并清掉 MO 自触发记录。
    const BG_PROPS = [
      'background', 'background-image', 'background-color',
      'background-repeat', 'background-position', 'background-attachment', 'background-size',
    ];
    let bodyMo = null;
    let initialCleanDone = false;
    let bgClickGuardBound = false;

    // 仅在未能抢先清除 data-href（脚本晚于 loading 启动，或 body 后续二次被挂 data-href）时启用捕获拦截兜底，
    // 正常抢先清除后不拦截 body 事件，避免宽屏两侧点击空白无法关闭弹窗。
    const enableBgClickGuard = () => {
      if (bgClickGuardBound) return;
      bgClickGuardBound = true;
      ['mousedown', 'mouseup', 'click'].forEach((type) => window.addEventListener(type, (e) => {
        if (e.target === document.body) e.stopImmediatePropagation();
      }, true));
    };

    const cleanBody = () => {
      const b = document.body;
      if (!b) return;
      let mutated = false;
      if (b.hasAttribute('data-href')) {
        const preempted = !initialCleanDone && document.readyState === 'loading';
        b.removeAttribute('data-href');
        mutated = true;
        if (!preempted) enableBgClickGuard();
      }
      if (b.style && BG_PROPS.some((p) => b.style.getPropertyValue(p))) {
        BG_PROPS.forEach((p) => b.style.removeProperty(p));
        mutated = true;
      }
      initialCleanDone = true;
      // 丢弃本次由我们自己修改 body 属性产生的观测记录，防止无意义 MO 重入。
      if (mutated && bodyMo && typeof bodyMo.takeRecords === 'function') bodyMo.takeRecords();
    };

    // 图片广告外层套着一个类名随机的 div，只装着广告链接；校验不含非空白文本节点后再隐藏，防误杀图文混排。
    const isAdOnlyShell = (el) => {
      if (!el || el.tagName !== 'DIV' || el.closest('footer')) return false;
      let hasAd = false;
      for (const child of el.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) {
          if (child.nodeValue && child.nodeValue.trim()) return false;
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          if (!child.matches(AD_LINK)) return false;
          hasAd = true;
        }
      }
      return hasAd;
    };

    const hideShell = (img) => {
      const shell = img.parentElement && img.parentElement.parentElement;
      if (isAdOnlyShell(shell) && shell.style.getPropertyValue('display') !== 'none') {
        shell.style.setProperty('display', 'none', 'important');
      }
    };

    hideAdShells = (node) => {
      if (!node || node.nodeType !== Node.ELEMENT_NODE) return;
      if (node.matches(`${AD_LINK} > img`)) hideShell(node);
      if (node.querySelectorAll) node.querySelectorAll(`${AD_LINK} > img`).forEach(hideShell);
    };

    let styled = false;
    let earlyAdMo = null;
    let earlyAdQueue = new Set();
    let earlyAdTimer = null;

    const flushEarlyAds = () => {
      earlyAdTimer = null;
      const items = earlyAdQueue;
      earlyAdQueue = new Set();
      items.forEach((n) => { if (n.isConnected) hideAdShells(n); });
    };

    detachEarlyAdObserver = () => {
      if (earlyAdMo) { earlyAdMo.disconnect(); earlyAdMo = null; }
      if (earlyAdTimer) { clearTimeout(earlyAdTimer); earlyAdTimer = null; }
      if (earlyAdQueue.size) flushEarlyAds();
    };

    const onBody = () => {
      cleanBody();
      bodyMo = new MutationObserver(cleanBody);
      bodyMo.observe(document.body, { attributes: true, attributeFilter: ['data-href', 'style'] });
      hideAdShells(document.body);
      // DOMContentLoaded 之前用轻量节流 MO 清理流式解析插入的广告壳；主引擎启动后会合并为单一子树 MO。
      earlyAdMo = new MutationObserver((muts) => {
        for (const m of muts) {
          m.addedNodes.forEach((n) => {
            if (n.nodeType === Node.ELEMENT_NODE) earlyAdQueue.add(n);
          });
        }
        if (!earlyAdTimer && earlyAdQueue.size) earlyAdTimer = setTimeout(flushEarlyAds, 60);
      });
      earlyAdMo.observe(document.body, { childList: true, subtree: true });
    };

    const tryStart = () => {
      if (!styled && (document.head || document.documentElement)) {
        (document.head || document.documentElement).appendChild(style);
        styled = true;
      }
      if (!document.body) return false;
      onBody();
      return true;
    };

    if (!tryStart()) {
      const bootMo = new MutationObserver(() => { if (tryStart()) bootMo.disconnect(); });
      bootMo.observe(document, { childList: true, subtree: true });
    }
  }

  // ===================== 翻译与机翻主引擎（页面解析完后启动） =====================
  function hltvZhMain() {
    if (!document.body) return;

    // 精确匹配词表：键为去掉首尾空白后的原文（区分大小写先查，查不到时按规则回退小写表）。
    // 术语保留英文：HLTV、Major、MVP/EVP、Top20、VRS、FPL、LAN、CS2/CSGO、Rating、FACEIT、Fantasy、地图名、Best of X。
    const DICT = {
      // —— 顶部主导航 ——
      'News': '新闻',
      'Matches': '比赛',
      'Results': '结果',
      'Ranking': '排名',
      'Events': '赛事',
      'All events': '全部赛事',
      'Ongoing': '进行中',
      'Archive': '历史赛事',
      'Calendar': '赛历',
      'VRS Invites': 'VRS 邀请',
      'Live': '直播中',
      'Players': '选手',
      'Retired Players': '退役选手',
      'Transfers': '转会',
      'Prospects': '新星',
      'Player explorer': '选手检索',
      'Hall of Fame': '名人堂',
      'Stats': '数据',
      'Stats overview': '数据总览',
      'Top players': '顶级选手',
      'Top teams': '顶级战队',
      'Maps': '地图',
      'Fantasy Overview': 'Fantasy 总览',
      'Forum': '论坛',
      'Betting': '博彩',
      'Casino Hub': '娱乐城',
      'Hardware & Tweaks': '硬件与调校',
      'Bugs & Suggestions': '问题与建议',
      'Media': '媒体',
      'HLTV Confirmed': 'HLTV 认证',
      'Galleries': '图集',
      'Games': '小游戏',
      'Timeline Game': '时间线小游戏',
      'Duel': '对决',
      'High Low': '猜高低',
      'Gridgame': '九宫格',
      'Mystery player': '神秘选手',
      'Mystery': '神秘选手',
      'Awards': '年度奖项',
      'Awards overview': '奖项总览',
      'Top 20 Predictions': 'Top 20 预测',
      'Brain': 'Brain 助手',
      'Betting US': '博彩（美国）',
      'Betting Canada': '博彩（加拿大）',
      'Betting UK': '博彩（英国）',
      'Betting India': '博彩（印度）',
      'Betting Brazil': '博彩（巴西）',
      'Betting Sweden': '博彩（瑞典）',
      'Betting Denmark': '博彩（丹麦）',
      'Betting Other Locations': '博彩（其他地区）',
      'Compare odds': '赔率对比',
      'Analytics': '分析',
      'Skins': '皮肤',
      'Search': '搜索',
      'Search...': '搜索…',

      // —— 登录 / 设置弹窗 / 比赛筛选 ——
      'Username': '用户名',
      'Password': '密码',
      'Email': '邮箱',
      'Sign in with Steam': '使用 Steam 登录',
      'Sign in with Google': '使用 Google 登录',
      'Remember me': '记住我',
      'Forgot password': '忘记密码',
      'Login': '登录',
      'Sign up': '注册',
      'Recover': '找回',
      'Back': '返回',
      'Sign in': '登录',
      'Continue with Google': '使用 Google 继续',
      'Continue with Steam': '使用 Steam 继续',
      'Continue': '继续',
      'Settings': '设置',
      'Theme': '主题',
      'Day': '日',
      'Night': '夜间',
      'Auto': '自动',
      'Show results': '显示比分',
      'Yes': '是',
      'No': '否',
      'Automatic Timezone': '自动时区',
      'On': '开',
      'Off': '关',
      'Timezone': '时区',
      'Force desktop mode': '强制桌面版',
      'Match filter settings': '比赛筛选设置',
      'Expand': '展开',
      'Enable filter': '启用筛选',
      'Reset filter': '重置筛选',
      'Match type': '比赛类型',
      'Live match': '直播比赛',
      'Star filter': '星级筛选',
      'Clear': '清除',
      'Min. stars': '最低星级',
      'Event type': '赛事类型',
      'Team': '战队',
      'Teams': '战队',

      // —— 侧边栏标题 ——
      'AWARD BY': '奖项提供',
      'Player of the week': '本周最佳选手',
      'Most damage / round': '场均伤害最高',
      'Ranking by': '排名提供',
      'Complete ranking': '完整排名',
      'Last updated:': '最近更新：',
      'Event calendar': '赛历',
      'FPL RANKING': 'FPL 排名',
      "TODAY'S MATCHES": '今日比赛',
      'RECENT ACTIVITY': '最新动态',
      'Forum preferences': '论坛偏好',
      'Enable Sport mode': '启用体育模式',
      'Enable Off Topic': '显示灌水区',
      'MINIGAME': '小游戏',
      'Timeline': '时间线',
      'Play': '开始',
      'TOP 30 TRANSFERS': '前 30 转会',
      'BENCH': '替补',
      'No team': '无战队',
      'Coach': '教练',
      'All transfers': '全部转会',
      'Now playing': '正在直播',
      'Top streams': '热门直播',
      'All': '全部',
      'Casters': '解说',
      'Streamers': '主播',
      'Organizers': '主办方',
      "Today's news": '今日新闻',
      "Yesterday's news": '昨日新闻',
      'Previous news': '更早新闻',

      // —— 比赛 / 结果页 ——
      'Live Counter-Strike matches': '正在进行的 CS 比赛',
      'Upcoming Counter-Strike matches': '即将进行的 CS 比赛',
      'Featured results': '精选结果',
      'Filters': '筛选',
      'Stars': '星级',
      'Time': '时间',
      'All time': '全部时间',
      'Last month': '近 1 个月',
      'Last 3 months': '近 3 个月',
      'Last 6 months': '近 6 个月',
      'Last 12 months': '近 12 个月',
      'Majors': 'Major',
      'Big events': '大型赛事',
      'MVP events': '有 MVP 的赛事',
      'Online': '线上',
      'Lan': '线下 LAN',
      'All matches': '全部比赛',
      'Grand final': '总决赛',
      'Playoffs': '季后赛',
      'Pre-playoff': '季后赛前',
      'Map': '地图',
      'Season': '赛季',
      'Event': '赛事',
      'Player': '选手',
      'Game': '游戏版本',
      'Valve ranked': 'Valve 积分赛',
      'Both': '全部',
      'Ranked': '计积分',
      'Unranked': '不计积分',

      // —— 赛事页 ——
      'Ongoing events': '进行中的赛事',
      'Played events': '已结束的赛事',
      'Upcoming events': '即将开始的赛事',
      'Ongoing & upcoming': '进行中及即将开始',
      'Finished': '已结束',
      'International LAN': '国际 LAN',
      'Intl. LAN': '国际 LAN',
      'Regional LAN': '地区 LAN',
      'Reg. LAN': '地区 LAN',
      'Local LAN': '本地 LAN',
      'TBA': '待定',
      'Prize': '奖金',
      'Other': '其他',
      'Prize pool': '奖金池',
      'Prizepool': '奖金池',
      'Remove': '移除',
      'Attending teams': '参赛战队',
      'Attending player': '参赛选手',

      // —— 排名页 ——
      'World': '世界',
      'Invites': '邀请',
      'Ranking details': '排名详情',
      'Regional': '地区',
      'HLTV Team profile': 'HLTV 战队资料',
      'January': '1 月', 'February': '2 月', 'March': '3 月', 'April': '4 月', 'May': '5 月', 'June': '6 月',
      'July': '7 月', 'August': '8 月', 'September': '9 月', 'October': '10 月', 'November': '11 月', 'December': '12 月',
      'Year': '年',
      'Month': '月',

      // —— 战队 / 选手页 ——
      'Info': '资料',
      'Roster': '阵容',
      'Achievements': '成就',
      'Trophies': '奖杯',
      'Winrate': '胜率',
      'Status': '状态',
      'Roster timeline': '阵容时间线',
      'Date': '日期',
      'Match': '比赛',
      'Placement': '名次',
      'Tournament': '赛事',
      'Trophy': '奖杯',
      'FAQ': '常见问题',
      'All Stickers': '全部贴纸',
      'Paper': '普通',
      'Foil': '闪亮',
      'Holo': '全息',
      'Gold': '金色',
      'World ranking development': '世界排名走势',
      'See the team fans leaderboard': '查看战队粉丝排行榜',
      'Player stats': '选手数据',
      'Upcoming & recent matches': '近期与即将进行的比赛',
      'Browse CS2 Skins': '浏览 CS2 皮肤',
      'Show loadout': '查看配装',
      'Show inventory': '查看库存',
      'Time period': '时间段',
      'Upcoming events calendar': '即将开始的赛历',
      'Sync to your calendar': '同步到你的日历',
      'Stats from entire coach period': '执教期间全部数据',
      'Stats from entire team period *': '在队期间全部数据 *',

      // —— 转会页 / 比赛筛选 ——
      'Counter-Strike transfers': 'CS 转会',
      'Show free agents only': '只看自由选手',
      'Match filters': '比赛筛选',
      'Clear all': '全部清除',
      'Star': '星标',
      'Starred matches only': '只看星标比赛',
      'Region': '地区',
      'Location': '地点',
      'Set filters': '设置筛选',
      'Sort by:': '排序：',
      'Clear filters': '清除筛选',
      'Matches for you': '为你推荐的比赛',
      'No matches for you yet.': '暂无推荐比赛。',
      'Why am I seeing': '为什么会看到',
      'these matches?': '这些比赛？',
      "Tomorrow's matches": '明日比赛',
      'Featured': '精选',
      'Today': '今天',
      'Require all players': '须包含全部选手',
      'Require all teams': '须包含全部战队',
      'Mon': '一', 'Tue': '二', 'Wed': '三', 'Thu': '四', 'Fri': '五', 'Sat': '六', 'Sun': '日',
      "Any matchup that fits one or more of the criteria set in the filter will feature in the today's matches column.": '符合任一筛选条件的对局都会显示在「今日比赛」栏中。',

      // —— 数据页 ——
      'Event filter': '赛事筛选',
      'Time filter': '时间筛选',
      'Opponent ranking': '对手排名',
      'Map filter': '地图筛选',
      'Version': '版本',
      'Quick navigation': '快速导航',
      'Best players': '最佳选手',
      'Top events': '顶级赛事',
      'Pistol rounds': '手枪局',
      'Flashbangs': '闪光弹',
      'Grenades': '投掷物',
      'Top weapons': '常用武器',
      'Navigation': '导航',
      'Overview': '总览',
      'Leaderboards': '排行榜',
      'Compare': '对比',
      '1.6 stats section': '1.6 数据专区',
      'Search stats': '搜索数据',
      'Country': '国家/地区',
      'Gender': '性别',
      'Men': '男子',
      'Women': '女子',
      'Age': '年龄',
      'Min age': '最小年龄',
      'Max age': '最大年龄',
      'Maps in filter': '筛选内地图',
      'Min. maps:': '最少地图数：',
      'Both sides': '双方',
      'CT Side': 'CT 方',
      'T Side': 'T 方',
      'Role': '定位',
      'Everyone': '全部',
      'Riflers': '步枪手',
      'IGLs': '指挥',
      'Rounds': '回合',
      'Firepower': '火力',
      'Entrying': '突破',
      'Trading': '补枪',
      'Opening': '首杀',
      'Closing': '残局',
      'Sniping': '狙击',
      'Utility': '道具',

      // —— 排名 / 战队页 ——
      'Valve ranking': 'Valve 排名',
      'World ranking': '世界排名',
      'Weeks in top30 for core': '核心阵容进入前 30 周数',
      'Average player age': '平均年龄',
      'For core': '核心阵容',
      'For team': '战队',
      'Current ranking': '当前排名',
      'Peak': '最高排名',
      'Time at peak': '最高排名持续',
      'STARTER': '首发',
      'BENCHED': '替补',

      // —— 选手页 ——
      'Born': '出生',
      'Current team': '当前战队',
      'Contract ends': '合同到期',
      'Certainty': '可信度',
      'Source': '来源',
      'Prize money': '奖金',
      'Player achievements': '选手成就',
      'Days in current team': '在现队天数',
      'Days in teams': '在各队天数',
      'Trusted HLTV Partner': 'HLTV 认证合作方',
      'Match verified skins': '比赛中验证过的皮肤',
      'Pistols': '手枪',
      'Rifles': '步枪',
      'Mid-Tier': '中端武器',

      // —— 转会页 / 侧栏奖项 ——
      'Date filter': '日期筛选',
      'Ranking filter': '排名筛选',
      'Country filter': '国家/地区筛选',
      'Clutches': '残局获胜',
      'AWP kills / round': '场均 AWP 击杀',
      'Forum rules': '论坛规则',
      'More news': '更多新闻',
      'See full world ranking': '查看完整世界排名',
      'See all transfers': '查看全部转会',
      'All forums': '全部论坛',
      'Quarterfinal': '四分之一决赛',
      'Semifinal': '半决赛',

      // —— 比赛详情页 ——
      'Bets': '投注',
      'Lineups': '阵容',
      'Map stats': '地图数据',
      'Match stats': '比赛数据',
      'Information': '比赛信息',
      'Past matches': '过往比赛',
      'Watch': '观看',
      'Filter': '筛选',
      'Remember filter': '记住筛选',
      'HLTV Live': 'HLTV 直播',
      'All streams': '全部直播',
      'Scoreboard': '记分板',
      'Normal': '普通',
      'Advanced': '高级',
      'Eco-adjusted': '经济修正',
      'Eco-adj': '经济修正',
      'Side': '阵营',
      'Terrorist': 'T 方',
      'Counter-Terrorist': 'CT 方',
      'All maps': '全部地图',
      'Detailed stats': '详细数据',
      'Simulated': '模拟',
      'Veto simulation': '模拟 BP',
      'Map chances': '地图出现概率',
      'Confidence': '置信度',
      'Game log': '对局日志',
      'Hide minimap': '隐藏小地图',
      'Round started': '回合开始',
      'Round over': '回合结束',
      'Enemy eliminated': '敌方全灭',
      'Regional betting': '地区博彩',
      'Highlighted stats': '重点数据',
      '(Past 3 months)': '（近 3 个月）',
      'Kills per round': '场均击杀',
      'Deaths per round': '场均死亡',
      'Multi-kill rating': '多杀评分',
      'Round Swing': '回合影响力',
      'Average damage per round': '场均伤害',
      'Full comparison': '完整对比',
      'Win %': '胜率',
      'Pick %': '选图率',
      'Ban %': '禁图率',
      'Pick': '选',
      'Ban': '禁',
      'Matches, past 3 months': '近 3 个月比赛',
      'Core': '核心阵容',
      'Head to head': '历史交锋',
      'Wins': '胜场',
      'Overtimes': '加时',
      'VRS forecast': 'VRS 预测',
      'current': '当前',
      'team wins': '战队获胜',
      'If': '若',
      'team loses': '战队落败',
      'VRS invite stakes': 'VRS 邀请影响',
      'Now': '当前',
      'Win': '胜',
      'Loss': '负',
      'Previous in event': '本赛事上场',
      'Next in event': '本赛事下场',
      'Other upcoming': '其他即将开始',
      'Projected VRS points after this match': '本场比赛后的 VRS 积分预测',
      'Potential VRS points gained or lost': '本场比赛可能增减的 VRS 积分',
      'How this match could affect the Valve Regional Standings': '本场比赛对 Valve 地区排名的潜在影响',
      'How this match affects Valve Regional Standings': '本场比赛对 Valve 地区排名的影响',
      'How this match affects upcoming event invites': '本场比赛对即将到来赛事邀请的影响',

      // —— 赛事详情页 ——
      'Player Share:': '选手分成：',
      'Club Share:': '俱乐部分成：',
      'Brackets': '对阵图',
      '3rd Place Decider Match': '季军赛',
      'Group play': '小组赛',
      'Detailed view': '详细视图',
      'Simulator': '模拟器',
      'Group Swiss': '瑞士轮小组',
      'Record': '战绩',
      'Prize distribution': '奖金分配',
      'Highlights': '精彩集锦',
      'Browse highlights': '浏览集锦',
      'Back to overview': '返回总览',
      'Playing...': '播放中…',
      'views': '次观看',
      'Teams attending': '参赛战队',
      'Show lineups': '显示阵容',
      'VRS (Global)': 'VRS（全球）',
      'Formats': '赛制',
      'Group stage': '小组赛',
      'Swiss Bo3': '瑞士轮 Bo3',
      'Related events': '相关赛事',
      'Event data': '赛事信息',
      'Start date': '开始日期',
      'End date': '结束日期',
      'Invite date': '邀请日期',
      'VRS date': 'VRS 日期',
      'VRS weight': 'VRS 权重',
      'Total prize pool': '总奖金池',
      'Player share': '选手分成',
      'Club share': '俱乐部分成',
      'Map pool': '地图池',
      'Top 4': '前 4',
      'Else': '其他',

      // —— 新闻页 / 论坛页界面 ——
      'Jump to comments': '跳转到评论',
      'Clip link': '片段链接',
      'Clip': '片段',
      'Share': '分享',
      'Link copied': '链接已复制',
      'Read more': '延伸阅读',
      'Live updates': '实时更新',
      'Jump to latest': '跳至最新',
      'Back to top': '返回顶部',
      'Close': '关闭',
      'Show comments': '显示评论',
      'Hide comments': '隐藏评论',
      'Load more': '加载更多',
      'Time is adjusted to your selected timezone': '时间已按你所选时区调整',
      'Past 3 months': '近 3 个月',
      'Age:': '年龄：',
      'Team:': '战队：',
      'Maps played:': '已赛地图：',
      'Subscribe': '订阅',
      'Learn what is happening - and why.': '了解发生了什么，以及为什么。',
      "Don't want to miss the news like you miss CS:GO?": '不想像错过 CS:GO 一样错过最新资讯？',
      'Privacy Policy': '隐私政策',
      'Thread has been deleted': '该主题已被删除',
      'Topics are hidden when running Sport mode.': '体育模式下主题已隐藏。',
      'Reply': '回复',
      'Quote': '引用',
      'Report': '举报',
      'Edit': '编辑',
      'Delete': '删除',
      'AI generated': 'AI 生成',
      'Back to comment': '返回评论',
      'Short news comments': '简讯评论',
      'Live win probability': '实时胜率',
      'No promocode available': '无需优惠码',
      'Map by': '地图提供',
      'Last year': '近一年',
      'Highest Rank': '最高排名',
      'Maps played': '已赛地图',
      'Days in team': '在队天数',
      'No transfers in this time period': '该时间段内没有转会',
      'points)': '分)', // 排名页「(922<span> HLTV</span> points)」被拆成三段
      'Current win streak': '当前连胜',
      'Win rate': '胜率',
      'Ended': '已结束',
      'Legends': '传奇组',
      '1/4 final': '八强',
      'Map win statistics past 3 months': '近 3 个月地图胜率',
      'Biggest win on map': '单图最大胜分差',
      'Biggest loss on map': '单图最大负分差',
      'Veto data': 'BP 数据',
    };

    // 这些短词必须区分大小写，避免全大写 LAN/NOW/MAY 被回退误译。
    const EXACT_CASE_KEYS = new Set(['Lan', 'Now', 'May']);
    const DICT_LOWER = {};
    for (const k of Object.keys(DICT)) {
      if (!EXACT_CASE_KEYS.has(k)) DICT_LOWER[k.toLowerCase()] = DICT[k];
    }

    const MONTHS = {
      January: 1, February: 2, March: 3, April: 4, May: 5, June: 6,
      July: 7, August: 8, September: 9, October: 10, November: 11, December: 12,
    };
    const MON3 = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
    const WEEKDAYS = { Monday: '周一', Tuesday: '周二', Wednesday: '周三', Thursday: '周四', Friday: '周五', Saturday: '周六', Sunday: '周日' };

    // 地区 / 国家名：用浏览器自带 Intl.DisplayNames 生成，过滤非国家码并补齐 HLTV 常见写法。
    const EXCLUDE_REGION_CODES = new Set(['ZZ', 'XA', 'XB', 'UN', 'EU', 'EZ', 'QO', 'AQ']);
    const AMBIGUOUS_REGIONS = new Set(['Chad', 'Jordan', 'Georgia', 'Mali', 'Niger']);
    const REGIONS = {
      'Europe': '欧洲', 'Asia': '亚洲', 'Africa': '非洲', 'Oceania': '大洋洲',
      'North America': '北美', 'South America': '南美', 'Americas': '美洲', 'CIS': '独联体',
    };
    const REGION_CODES = Object.create(null); // 2 字母 ISO 国家码（仅用于「城市, XX」带逗号的地点格式，防无上下文误译）
    try {
      const en = new Intl.DisplayNames(['en'], { type: 'region' });
      const zh = new Intl.DisplayNames(['zh-Hans'], { type: 'region' });
      const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      for (const a of A) for (const b of A) {
        const code = a + b;
        if (EXCLUDE_REGION_CODES.has(code)) continue;
        const e = en.of(code);
        const z = zh.of(code);
        if (e && e !== code) {
          if (z && z !== code) REGION_CODES[code] = z;
          if (!(e in REGIONS)) REGIONS[e] = z;
        }
      }
    } catch (e) { /* 旧浏览器没有 Intl.DisplayNames，只用手工表 */ }
    Object.assign(REGIONS, {
      'Hong Kong': '香港', 'Macau': '澳门', 'Macao': '澳门', 'Taiwan': '台湾',
      'Türkiye': '土耳其', 'Turkey': '土耳其', 'Czech Republic': '捷克', 'Czechia': '捷克',
      'Korea': '韩国', 'South Korea': '韩国', 'Russia': '俄罗斯', 'United States': '美国', 'USA': '美国',
      'United Kingdom': '英国', 'UK': '英国', 'Bosnia and Herzegovina': '波黑', 'Bosnia & Herzegovina': '波黑',
      'North Macedonia': '北马其顿', 'Kosovo': '科索沃', 'Vietnam': '越南', 'Iran': '伊朗', 'Syria': '叙利亚',
    });
    Object.assign(REGION_CODES, {
      HK: '香港', MO: '澳门', TW: '台湾', TR: '土耳其', CZ: '捷克', KR: '韩国',
      RU: '俄罗斯', US: '美国', GB: '英国', UK: '英国', BA: '波黑', MK: '北马其顿',
      XK: '科索沃', VN: '越南', IR: '伊朗', SY: '叙利亚',
    });

    // 上下文辅助函数（全部接收 el 参数，杜绝全局状态递归覆盖 Bug）。
    const PERSON_NAME_SEL = 'a[href^="/player/"], .player-nick, .player-name, .team-name, .author, .forum-author, .username';
    const inPlacements = (el) => !!(el && el.closest && el.closest('.placements'));
    const inSimulatedVeto = (el) => !!(el && el.closest && el.closest('.simulated-veto, .simulated-veto-step'));
    const inAuthorContext = (el) => !!(el && el.closest && (
      el.closest('.author, .news-author, .fragment-author, .fragment-additional-info, .article-info, .authorName, .byline, .news-item-info, [class*="author"]')
      || (el.querySelector && el.querySelector('a[href^="/profile/"]'))
    ));
    const inDateOrChart = (el) => !!(el && el.closest && el.closest(
      'svg, .chart-container, .team-chart-container, .highcharts-container, .calendar, .date, .datepicker, .month-selector, .ranking-date, select, option, [class*="chart"], [class*="calendar"], [class*="date"]'
    ));
    const BY_STOPWORDS = /^(?:default|date|time|name|rank|ranking|rating|popularity|relevance|newest|oldest|most|least|team|player|event|map|all|none|region|country|stars?)$/i;
    const BAR_LABELS = { 'Online': '线上', 'TBA': '待定' };
    // 与北美州缩写、巴西州缩写及 CS 赛区（NA/SA）高度碰撞的 2 字母代码，无国旗交叉校验时禁止按国家码翻译。
    const AMBIGUOUS_ISO_CODES = new Set([
      'NA', 'SA',
      'AL', 'AR', 'AZ', 'CA', 'CO', 'DE', 'GA', 'ID', 'IL', 'IN', 'KY', 'LA',
      'MA', 'MD', 'ME', 'MN', 'MO', 'MS', 'MT', 'NC', 'NE', 'PA', 'PR', 'SC', 'SD', 'TN', 'VA',
      'AM', 'BA', 'ES', 'MG', 'PE',
    ]);
    const LOCATION_CONTAINER_SEL = '.col-desc, .location, .event-location, .flag-align';

    const lookupRegion = (name) => {
      if (Object.prototype.hasOwnProperty.call(REGIONS, name)) return REGIONS[name];
      if (name === 'Other') return '其他';
      return null;
    };

    function getNearbyFlagCountry(el) {
      if (!el || !el.closest) return null;
      const cell = el.closest('.flag-align, .location, .event-location, td');
      let flags = [];
      if (cell && cell.querySelectorAll) {
        flags = [...cell.querySelectorAll('img.flag[title], img.flag[alt]')];
      } else if (el.parentElement && el.parentElement.children) {
        // 不跨子容器向下深查，仅看直接兄弟国旗，防止串行抓到其他行的国旗。
        flags = [...el.parentElement.children].filter((c) => c.matches && c.matches('img.flag[title], img.flag[alt]'));
      }
      if (flags.length !== 1) return null;
      const raw = (flags[0].getAttribute('title') || flags[0].getAttribute('alt') || '').trim();
      return raw ? lookupRegion(raw) : null;
    }

    function lookupRegionOrIso(name, el, hasBar) {
      const exact = lookupRegion(name);
      if (exact) return exact;
      if (!/^[A-Z]{2}$/.test(name) || !REGION_CODES[name]) return null;
      const candidate = REGION_CODES[name];
      const flagZh = getNearbyFlagCountry(el);
      // 防线 2：同行/容器存在国旗时，严格交叉校验国旗国家名与 2 字母码一致（避免 PA/DE 等配美国国旗误译）。
      if (flagZh) return flagZh === candidate ? candidate : null;
      // 防线 1：无国旗时排除高频州码与赛区缩写，且仅在地点容器或带 | 分隔符时放行安全 2 字母国家码。
      if (AMBIGUOUS_ISO_CODES.has(name)) return null;
      const inLoc = !!(el && el.closest && el.closest(LOCATION_CONTAINER_SEL));
      return (inLoc || hasBar) ? candidate : null;
    }

    const isLikelyCityName = (city, el) => {
      if (!city || city.length > 36 || /[!?:;"'()[\]{}]/.test(city)) return false;
      if (/(?:\.[a-z])|(?:\.\s+[a-z])/.test(city)) return false;
      if (el && el.closest && el.closest(PERSON_NAME_SEL)) return false;
      const words = city.split(/\s+/);
      if (words.length > 5) return false;
      // 避免英文整句（如「returns to Katowice」）误命中城市名。
      const NON_CITY_LOWER = new Set(['is', 'are', 'was', 'were', 'in', 'to', 'at', 'for', 'from', 'with', 'by', 'as', 'after', 'before', 'returns', 'beats', 'wins', 'loses']);
      for (let i = 0; i < words.length; i++) {
        if (NON_CITY_LOWER.has(words[i])) return false;
      }
      return true;
    };

    // 带变量的固定句式（日期、战队/选手名等原样保留）。回调签名统一为 (m, el)。
    const PATTERNS = [
      [/^Results for (\w+) (\d+)(?:st|nd|rd|th) (\d{4})$/, (m) => (MONTHS[m[1]] ? `${m[3]} 年 ${MONTHS[m[1]]} 月 ${m[2]} 日的结果` : m[0])],
      [/^Counter-Strike (.+?) ranking on (January|February|March|April|May|June|July|August|September|October|November|December) (\d+)(?:st|nd|rd|th)?, (\d{4})$/, (m) => {
        const scope = m[1] === 'World' ? '世界' : (REGIONS[m[1]] || null);
        return scope ? `${m[4]} 年 ${MONTHS[m[2]]} 月 ${m[3]} 日 CS ${scope}排名` : m[0];
      }],
      [/^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday) - (\d{4}-\d{2}-\d{2})$/, (m) => `${WEEKDAYS[m[1]]} - ${m[2]}`],
      [/^(January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})$/, (m) => `${m[2]} 年 ${MONTHS[m[1]]} 月`],
      [/^(All|Casters|Streamers|Organizers)\((\d+)\)$/, (m) => `${DICT[m[1]]}(${m[2]})`],
      [/^Teams \((\d+)\)$/, (m) => `战队 (${m[1]})`],
      // 首页右栏小游戏在线人数
      [/^(\d+) playing$/, (m) => `${m[1]} 人正在玩`],
      // 战队 / 选手 / 赛事页标题（显式分离末尾问号，避免吞进战队名）
      [/^Upcoming matches for (.+?)(\?)?$/, (m) => `${m[1]} 即将进行的比赛${m[2] ? '？' : ''}`],
      [/^Recent results for (.+?)(\?)?$/, (m) => `${m[1]} 近期结果${m[2] ? '？' : ''}`],
      [/^Latest results for (.+?)(\?)?$/, (m) => `${m[1]} 最新结果${m[2] ? '？' : ''}`],
      [/^See all results for (.+?)(\?)?$/, (m) => `查看 ${m[1]} 的全部结果${m[2] ? '？' : ''}`],
      [/^Match stats for (.+?)(\?)?$/, (m) => `${m[1]} 比赛数据${m[2] ? '？' : ''}`],
      [/^Team stats for (.+?)(\?)?$/, (m) => `${m[1]} 战队数据${m[2] ? '？' : ''}`],
      [/^Ongoing & upcoming events and leagues for (.+?)(\?)?$/, (m) => `${m[1]} 正在进行与即将开始的赛事与联赛${m[2] ? '？' : ''}`],
      [/^Played events and leagues for (.+?)(\?)?$/, (m) => `${m[1]} 参加过的赛事与联赛${m[2] ? '？' : ''}`],
      [/^All events attended by (.+?)(\?)?$/, (m) => `${m[1]} 参加过的全部赛事${m[2] ? '？' : ''}`],
      [/^Breakdown of (.+?)'s Major achievements(\?)?$/i, (m) => `${m[1]} 的 Major 成绩明细${m[2] ? '？' : ''}`],
      [/^Breakdown of (.+?)'s LAN achievements(\?)?$/, (m) => `${m[1]} 的 LAN 成绩明细${m[2] ? '？' : ''}`],
      [/^Breakdown of (.+?)'s teams(\?)?$/, (m) => `${m[1]} 的战队经历${m[2] ? '？' : ''}`],
      [/^Timeline of (.+?)'s teams(\?)?$/, (m) => `${m[1]} 的战队时间线${m[2] ? '？' : ''}`],
      [/^Major achievements for (.+?)(\?)?$/, (m) => `${m[1]} 的 Major 成绩${m[2] ? '？' : ''}`],
      [/^LAN achievements for (.+?)(\?)?$/, (m) => `${m[1]} 的 LAN 成绩${m[2] ? '？' : ''}`],
      [/^Trophy overview for (.+?)(\?)?$/, (m) => `${m[1]} 奖杯总览${m[2] ? '？' : ''}`],
      [/^All (.+?)'s trophies(\?)?$/, (m) => `${m[1]} 的全部奖杯${m[2] ? '？' : ''}`],
      [/^MVP overview for (.+?)(\?)?$/, (m) => `${m[1]} MVP 总览${m[2] ? '？' : ''}`],
      [/^All (.+?)'s MVP medals(\?)?$/, (m) => `${m[1]} 的全部 MVP 奖牌${m[2] ? '？' : ''}`],
      [/^EVP overview for (.+?)(\?)?$/, (m) => `${m[1]} EVP 总览${m[2] ? '？' : ''}`],
      [/^All events where (.+?) was an EVP(\?)?$/, (m) => `${m[1]} 获得 EVP 的全部赛事${m[2] ? '？' : ''}`],
      [/^Top 20 overview for (.+?)(\?)?$/, (m) => `${m[1]} Top20 总览${m[2] ? '？' : ''}`],
      [/^Team photos of (.+?)(\?)?$/, (m) => `${m[1]} 战队照片${m[2] ? '？' : ''}`],
      [/^All photos of players for (.+?)(\?)?$/, (m) => `${m[1]} 选手全部照片${m[2] ? '？' : ''}`],
      [/^Pictures of (.+?)(\?)?$/, (m) => `${m[1]} 的照片${m[2] ? '？' : ''}`],
      [/^All photos of (.+?)(\?)?$/, (m) => `${m[1]} 的全部照片${m[2] ? '？' : ''}`],
      [/^News posts mentioning (.+?)(\?)?$/, (m) => `提及 ${m[1]} 的新闻${m[2] ? '？' : ''}`],
      [/^World ranking development for (core|team)$/, (m) => (m[1] === 'core' ? '核心阵容世界排名走势' : '战队世界排名走势')],
      [/^Stickers: (.+)$/, (m) => `贴纸：${m[1]}`],
      [/^How many fans does (.+?) have\?$/, (m) => `${m[1]} 有多少粉丝？`],
      [/^(.+?) statistics$/, (m) => `${m[1]} 数据`],
      [/^Complete statistics for (.+?)(\?)?$/, (m) => `${m[1]} 完整数据${m[2] ? '？' : ''}`],
      [/^(.+?)'s inventory$/, (m) => `${m[1]} 的库存`],
      [/^(.+?)'s skins$/, (m) => `${m[1]} 的皮肤`],
      [/^(.+?)'s loadout$/, (m) => `${m[1]} 的配装`],
      [/^ranked #(\d+)$/, (m) => `排名第 ${m[1]}`],
      [/^(\d+)(?:st|nd|rd|th) of (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)$/, (m) => `${MON3[m[2]]} 月 ${m[1]} 日`],
      [/^(\d+) (day|week|year)s?$/, (m) => `${m[1]} ${{ day: '天', week: '周', year: '年' }[m[2]]}`],
      // 相对时间
      [/^(?:a few|a couple of) seconds? ago$/, () => '几秒前'],
      [/^(a|an|\d+) (second|minute|hour|day|week|month|year)s? ago$/, (m) => `${/^\d/.test(m[1]) ? m[1] : 1} ${{ second: '秒', minute: '分钟', hour: '小时', day: '天', week: '周', month: '个月', year: '年' }[m[2]]}前`],
      [/^(?:just now|now)$/i, () => '刚刚'],
      // 地区 / 国家：「Europe (4)」「Other (Online) |」「Online |」「TBA |」「Bucharest, Romania |」「Vila Nova de Gaia, PT |」「St. Louis, United States |」（保留竖线分隔符）
      [/^(.+?) \((\d+)\)$/, (m) => { const r = lookupRegion(m[1]); return r ? `${r} (${m[2]})` : m[0]; }],
      [/^(.+?) \(Online\)(\s*\|)?$/, (m) => { const r = lookupRegion(m[1]); return r ? `${r}（线上）${m[2] || ''}` : m[0]; }],
      [/^([^,|]+?)(\s*\|)$/, (m) => {
        const label = Object.prototype.hasOwnProperty.call(BAR_LABELS, m[1]) ? BAR_LABELS[m[1]] : lookupRegion(m[1]);
        return label ? `${label}${m[2]}` : m[0];
      }],
      [/^(.+), ([^,|]+?)(\s*\|)?$/, (m, el) => { const r = lookupRegionOrIso(m[2], el, Boolean(m[3])); return r && isLikelyCityName(m[1], el) ? `${m[1]}, ${r}${m[3] || ''}` : m[0]; }],
      [/^\((\d+) HLTV points\)$/, (m) => `（${m[1]} HLTV 分）`],
      [/^(\d+) points$/, (m) => `${m[1]} 分`],
      [/^\((\d+) points\)$/, (m) => `（${m[1]} 分）`],
      [/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d+)(?:st|nd|rd|th) (\d{4})$/, (m) => `${m[3]} 年 ${MON3[m[1]]} 月 ${m[2]} 日`],
      [/^Coach of (.+?)(\?)?$/, (m) => `${m[1]} 教练${m[2] ? '？' : ''}`],
      [/^Who plays for (.+)\?$/, (m) => `${m[1]} 的阵容是？`],
      [/^What is (.+?)'s current world rank\?$/, (m) => `${m[1]} 当前世界排名是多少？`],
      // 比赛列表页：未定胜者与推荐比赛空状态提示
      [/^(.+\/.+) winner$/, (m) => `${m[1]} 胜者`],
      [/^Click the (?:\.\.\.|…) icon next to a match to pin them for easier access, or check back later\.?$/, () => '点击比赛旁的 … 图标可置顶关注，或稍后再来查看'],
      // 比赛详情页：真实与模拟 BP、先手概率、地图数、VRS 预测
      [/^(\d+)\. (.+) (?:removed|removes) (.+)$/, (m) => `${m[1]}. ${m[2]} 禁用 ${m[3]}`],
      [/^(\d+)\. (.+) (?:picked|picks) (.+)$/, (m) => `${m[1]}. ${m[2]} 选择 ${m[3]}`],
      [/^(\d+)\. (.+) (?:was|is) left over$/, (m) => `${m[1]}. ${m[2]} 为剩余地图`],
      // 模拟 BP 将队名拆进子 span，尾随文本节点仅含「removes/picks <Map>」
      [/^(removes|picks) (.+)$/, (m, el) => (inSimulatedVeto(el) ? `${m[1] === 'removes' ? '禁用' : '选择'} ${m[2]}` : m[0])],
      [/^(.+) played in (\d+(?:\.\d+)?%) of simulations$/, (m) => `${m[1].replace(/ and (?=[^,]+$)/, ' 和 ')} 在 ${m[2]} 的模拟中出现`],
      [/^starts\s*[·•]\s*(\d+(?:\.\d+)?%)$/, (m) => `先手 · ${m[1]}`],
      [/^(.+?) starts$/, (m) => (m[1].length <= 36 && !/[.!?:]/.test(m[1]) ? `${m[1]} 先手` : m[0])],
      [/^(\d+) maps?$/, (m) => `${m[1]} 张地图`],
      [/^(\d+) possibilit(?:y|ies)$/, (m) => `${m[1]} 种可能`],
      [/^Either way ([\d.]+%)$/, (m) => `无论胜负 ${m[1]}`],
      [/^Simulated (.+ ago)$/, (m, el) => { const t = translateText(m[1], el); return t ? `${t}模拟` : m[0]; }],
      [/^(\d+) more invites? are affected$/, (m) => `另有 ${m[1]} 个邀请名额受影响`],
      [/^(\d+) more invites?$/, (m) => `还剩 ${m[1]} 个邀请名额`],
      [/^(\d+)(?:st|nd|rd|th) of (January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})$/, (m) => `${m[3]} 年 ${MONTHS[m[2]]} 月 ${m[1]} 日`],
      [/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d+)(?:st|nd|rd|th)$/, (m) => `${MON3[m[1]]} 月 ${m[2]} 日`],
      // 赛事详情页：名次、奖金分成、集锦
      [/^(\d+)(?:st|nd|rd|th)$/, (m, el) => (inPlacements(el) ? `第 ${m[1]} 名` : m[0])],
      [/^(\d+)-(\d+)(?:st|nd|rd|th)$/, (m, el) => (inPlacements(el) ? `第 ${m[1]}-${m[2]} 名` : m[0])],
      [/^\+ Club share: (.+)$/, (m) => `+ 俱乐部分成：${m[1]}`],
      [/^(\d+) views?$/, (m) => `${m[1]} 次观看`],
      [/^Day (\d+)$/, (m) => `第 ${m[1]} 天`],
      [/^(\d+) highlights?$/, (m) => `${m[1]} 个集锦`],
      // 新闻 / 论坛 / 邮件订阅
      [/^(\d+)([mhd]) ago$/, (m) => `${m[1]} ${{ m: '分钟', h: '小时', d: '天' }[m[2]]}前`],
      [/^(\d+) comments?$/, (m) => `${m[1]} 条评论`],
      [/^Load all \((\d+)\)$/, (m) => `全部加载（${m[1]}）`],
      [/^Last comment \((\d+)\)$/, (m) => `最新评论（${m[1]}）`],
      [/^Round (\d+)(:)?$/, (m) => `第 ${m[1]} 回合${m[2] ? '：' : ''}`],
      [/^By (\S+)$/, (m, el) => (inAuthorContext(el) && !BY_STOPWORDS.test(m[1]) ? `作者：${m[1]}` : m[0])],
      [/^(\d+) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)$/, (m) => `${MON3[m[2]]} 月 ${m[1]} 日`],
      [/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d+), (\d{1,2}:\d{2})$/, (m) => `${MON3[m[1]]} 月 ${m[2]} 日 ${m[3]}`],
      [/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d+) - (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d+)$/, (m) => `${MON3[m[1]]} 月 ${m[2]} 日 - ${MON3[m[3]]} 月 ${m[4]} 日`],
      [/^(\d+)(?:st|nd|rd|th) (January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})$/, (m) => `${m[3]} 年 ${MONTHS[m[2]]} 月 ${m[1]} 日`],
      [/^News posts from (\d{4})$/, (m) => `${m[1]} 年新闻`],
      [/^News from (\w+), (\d{4})$/, (m) => (MONTHS[m[1]] ? `${m[2]} 年 ${MONTHS[m[1]]} 月新闻` : m[0])],
      [/^(\w+), (\d{4})$/, (m) => (MONTHS[m[1]] ? `${m[2]} 年 ${MONTHS[m[1]]} 月` : m[0])],
      [/^(.+?)'s last (\d+) matches$/, (m) => `${m[1]} 最近 ${m[2]} 场比赛`],
      [/^I agree to receive HLTV news by email.*$/i, () => '我同意通过电子邮件接收 HLTV 资讯，并知悉可随时退订。'],
      // 战队页走势图横轴与日历里的月份缩写（限定在图表/日期上下文，避免误伤选手 ID）
      [/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)$/, (m, el) => (inDateOrChart(el) ? `${MON3[m[1]]} 月` : m[0])],
    ];

    // 只在这些区域里翻译（顶部导航、手机版导航、登录与设置弹窗、左右侧栏及最右栏、主内容区）。
    const SCOPES = '#navBarContainerFull, .navcon, #navBarSmartphone, .navbar-smartphone, #loginpopup, [class*="nav-popup"], [class*="navpopup"], .leftCol, .rightCol, .right2Col, .contentCol';
    // 这些区域彻底不做词表翻译（可由 TreeWalker 直接剪枝整棵子树）。
    const HARD_SKIP = 'footer, #onetrust-consent-sdk, .forum, .forum-topic, .post, .comment, .threading, .forum-middle, .transfer-movement, .brainbriefing-items, script, style, textarea, input, [contenteditable]';
    // 属性翻译跳过区域：与 HARD_SKIP 相同，但放行 input 以便翻译搜索框 placeholder。
    const ATTR_SKIP = 'footer, #onetrust-consent-sdk, .forum, .forum-topic, .post, .comment, .threading, .forum-middle, .transfer-movement, .brainbriefing-items, script, style, textarea, [contenteditable]';
    // 位于 .newstext-con 内但属于固定 UI 控件的区域，允许穿透 .newstext-con 走词表翻译。
    const UI_OVERRIDE = '.news-read-more-1-top, button.show-fragment-comments, .fragments-overview-wrapper';

    // 机器翻译目标：新闻标题与正文、论坛帖子与标题、比赛/赛事/战队页的描述文字。
    // 注意：.video-discription-text 为 HLTV 原站拼写错误，切勿改为 description。
    const MT_TARGETS = [
      '.newstext', '.featured-newstext', '.featured-small-newstext', 'h1.headline', '.newsgrouping-header',
      '.newstext-con > p', '.newstext-con > blockquote', '.newstext-con li',
      '.fragment-content > p', '.forum-middle', '.forum-topbar > .topic', '.activity .topic',
      'td.name > a[href^="/forums/threads/"]', '.standard-headline > a[href^="/forums/threads/"]',
      '.faq-answer > span', '.brainbriefing-item', '.brainbriefing-block-heading:not(a)', '.video-discription-text > span', '.veto-box .preformatted-text',
      // 直播更新类文章：头部标题与导语、要点链接、每条更新标题、延伸阅读标题、移动端概览抽屉内锚点标题、VRS 说明气泡
      '.news-with-frag-head-container h1', '.news-with-frag-head-container .summary-header', 'a.news-summary-headlines-link',
      'a.fragment-headline', '.news-read-more-1-bottom', '.fragments-overview-wrapper a[href^="#"]', '.tooltip-box.vrs-popup',
    ].join(', ');

    const DONE = new WeakMap(); // 文本节点 → 我们写入的译文，用于避免重复处理

    // 同一原文在不同位置含义不同时按所在区域覆盖。
    const CONTEXT = [
      ['[class*="nav-popup"]', { 'Day': '日间' }],
      ['.leftCol, .rightCol, .right2Col', { 'RESULTS': '比赛结果' }],
      // 排名页标签拆成「World」+「<span> ranking</span>」两段（窄屏只显示前一段）。
      ['.gtSmartphone-only', { 'ranking': '排名', 'rankings': '排名' }],
      // 「Top 20」在选手页是 HLTV 年度 Top20 榜单，只在筛选下拉和筛选按钮里译成「前 N」。
      ['option, .filter-column-content', { 'Top 5': '前 5', 'Top 10': '前 10', 'Top 20': '前 20', 'Top 30': '前 30', 'Top 50': '前 50' }],
    ];

    function translateText(raw, el) {
      const s = raw.replace(/\s+/g, ' ').trim();
      if (!s || !/[A-Za-z]/.test(s)) return null;
      if (el) {
        for (const [sel, map] of CONTEXT) {
          if (Object.prototype.hasOwnProperty.call(map, s) && el.closest(sel)) return map[s];
        }
      }
      if (Object.prototype.hasOwnProperty.call(DICT, s)) {
        if (s === 'May' && el && el.closest && el.closest(PERSON_NAME_SEL)) return null;
        return DICT[s];
      }
      const lower = s.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(DICT_LOWER, lower) && (s === s.toUpperCase() || s.includes(' '))) {
        return DICT_LOWER[lower];
      }
      if (Object.prototype.hasOwnProperty.call(REGIONS, s)) {
        if (AMBIGUOUS_REGIONS.has(s) && el && el.closest && el.closest(PERSON_NAME_SEL)) return null;
        return REGIONS[s];
      }
      for (const [re, fn] of PATTERNS) {
        const m = s.match(re);
        if (m) {
          const out = fn(m, el);
          if (out && out !== s) return out;
        }
      }
      return null;
    }

    function canTranslateTextEl(parent) {
      if (!parent || !parent.closest(SCOPES)) return false;
      if (parent.closest(HARD_SKIP) || parent.closest(MT_TARGETS)) return false;
      if (parent.closest('.newstext-con') && !parent.closest(UI_OVERRIDE)) return false;
      return true;
    }

    function canTranslateAttrEl(el) {
      if (!el || !el.closest(SCOPES)) return false;
      if (el.closest(ATTR_SKIP) || el.closest(MT_TARGETS)) return false;
      if (el.closest('.newstext-con') && !el.closest(UI_OVERRIDE)) return false;
      return true;
    }

    function handleTextNode(node) {
      if (DONE.get(node) === node.nodeValue) return;
      const parent = node.parentElement;
      if (!canTranslateTextEl(parent)) return;
      const zh = translateText(node.nodeValue, parent);
      if (zh == null) return;
      // 没有 value 属性的 <option> 以显示文字作为提交值：先把英文原文写进 value，再改显示文字，提交的值不变。
      if (parent.tagName === 'OPTION' && !parent.hasAttribute('value')) parent.setAttribute('value', parent.value);
      // 拆开的标签后半段（如「世界」+「 排名」）去掉前导空格，中文不需要词间空格。
      const lead = parent.matches('.gtSmartphone-only') ? '' : node.nodeValue.match(/^\s*/)[0];
      const tail = node.nodeValue.match(/\s*$/)[0];
      node.nodeValue = lead + zh + tail;
      DONE.set(node, node.nodeValue);
    }

    function handleAttrs(el) {
      for (const attr of ['placeholder', 'title']) {
        const v = el.getAttribute && el.getAttribute(attr);
        if (!v) continue;
        const zh = translateText(v, el);
        if (zh != null && zh !== v) el.setAttribute(attr, zh);
      }
    }

    const ATTR_SEL = 'input[placeholder], [title]';

    function walk(root) {
      if (!root) return;
      if (root.nodeType === Node.TEXT_NODE) {
        const p = root.parentElement;
        if (MT_ON && MT_AVAILABLE && p && p.closest) {
          const briefing = p.closest('.brainbriefing-item');
          if (briefing) { mtEnqueue(briefing); return; }
        }
        handleTextNode(root);
        return;
      }
      if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;

      // 利用 TreeWalker 的 FILTER_REJECT 剪枝 HARD_SKIP 与 MT_TARGETS 整棵子树，同时避免词表层抢先半译机翻目标。
      const skipRootForText = root.nodeType === Node.ELEMENT_NODE
        && root.closest
        && (root.closest(HARD_SKIP) || root.closest(MT_TARGETS));
      const skipRootForAttr = root.nodeType === Node.ELEMENT_NODE
        && root.closest
        && (root.closest(ATTR_SKIP) || root.closest(MT_TARGETS));

      if (!skipRootForText) {
        const tw = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
          acceptNode(node) {
            if (node.nodeType === Node.ELEMENT_NODE) {
              if (node.matches && (node.matches(HARD_SKIP) || node.matches(MT_TARGETS))) {
                return NodeFilter.FILTER_REJECT;
              }
              return NodeFilter.FILTER_SKIP;
            }
            return NodeFilter.FILTER_ACCEPT;
          },
        });
        let n;
        while ((n = tw.nextNode())) handleTextNode(n);
      }

      if (!skipRootForAttr) {
        if (root.matches && root.matches(ATTR_SEL) && canTranslateAttrEl(root)) handleAttrs(root);
        if (root.querySelectorAll) {
          root.querySelectorAll(ATTR_SEL).forEach((el) => {
            if (canTranslateAttrEl(el)) handleAttrs(el);
          });
        }
      }

      scanBlocks(root);
    }

    // ===================== 段落级处理：转会句式 + 机器翻译 =====================
    // 段落里的链接（战队、选手名）、图片、换行等子节点替换成 ⟦n⟧ 占位符，只翻文字，回填时把原节点放回原位，
    // 所以链接、事件监听都不受影响；译文里占位符对不上就放弃，保持英文。
    const PH = (i) => `⟦${i}⟧`;
    const PH_RE = /⟦(\d+)⟧/g;
    // 术语标记：继续使用 {{…}}（不退回强校验 ⟦n⟧，避免偶发被吞导致整句弃翻）。
    const TERM_MARK_RE = /\{\{\s*([^{}]+?)\s*\}\}/g;
    // 行内格式元素：本身作为占位符保留，但其内部文字另行翻译。
    const INLINE_TEXT = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'SPAN', 'BLOCKQUOTE', 'P', 'DIV', 'LI', 'SMALL']);
    // 战队页 AI 摘要把每个单词包成一个 span 做打字动画，序列化时当成普通文字。
    const FLATTEN = 'span.brainbriefing-word';

    const TERM_RE = /\b(?:Majors?|Counter-Strike|CS2|CSGO|CS:GO|HLTV|LAN|MVPs?|EVPs?|VRS|IGLs?|AWP(?:er)?s?|Rating(?: \d+\.\d+)?|KAST|ADR|FACEIT|FPL|RMR|MR12|BO[135]|Bo[135]|Top ?(?:10|20|30)|Fantasy|[Cc]lutch|[Ee]co|PGL|BLAST|IEM|ESL|CCT)\b/g;

    const reattachedNodes = new WeakSet();

    function serialize(el) {
      const parts = [];
      let text = '';
      let pre = false;
      try {
        if (typeof getComputedStyle === 'function') pre = /pre/.test(getComputedStyle(el).whiteSpace || '');
      } catch (e) { /* 忽略样式读取异常 */ }
      const addText = (v) => {
        if (pre && v.includes('\n')) {
          v.split('\n').forEach((seg, i) => {
            if (i) { parts.push(document.createTextNode('\n')); text += PH(parts.length - 1); }
            text += seg.replace(/\s+/g, ' ');
          });
        } else {
          text += v.replace(/\s+/g, ' ');
        }
      };
      for (const n of el.childNodes) {
        if (n.nodeType === Node.TEXT_NODE) addText(n.nodeValue);
        else if (n.nodeType === Node.ELEMENT_NODE) {
          if (n.matches && n.matches(FLATTEN) && !n.querySelector('a, img')) addText(n.textContent);
          else { parts.push(n); text += PH(parts.length - 1); }
        }
      }
      // 按约定保留英文的 CS 术语用 {{…}} 标记，避免被机翻意译（如 Major → 特锦赛）。
      text = text.replace(TERM_RE, (t) => `{{${t}}}`);
      return { text: text.replace(/^ +| +$/g, ''), parts };
    }

    function buildNodes(zh, parts) {
      const clean = zh.replace(TERM_MARK_RE, '$1');
      const nodes = [];
      const seen = new Set();
      let last = 0;
      let m;
      PH_RE.lastIndex = 0;
      while ((m = PH_RE.exec(clean))) {
        const i = +m[1];
        if (!parts[i] || seen.has(i)) return null;
        if (m.index > last) nodes.push(document.createTextNode(clean.slice(last, m.index)));
        nodes.push(parts[i]);
        seen.add(i);
        last = PH_RE.lastIndex;
      }
      if (seen.size !== parts.length) return null;
      if (last < clean.length) nodes.push(document.createTextNode(clean.slice(last)));
      return nodes;
    }

    function normalizeFaqLinks(el, nodes) {
      if (!el.closest || !el.closest('.faq-answer')) return;
      for (let idx = 0; idx < nodes.length; idx++) {
        const node = nodes[idx];
        if (node.nodeType !== Node.ELEMENT_NODE || node.tagName !== 'A') continue;
        const txt = (node.textContent || '').trim();
        const m = txt.match(/^ranked (#\d+)$/i);
        if (m) {
          const prevText = idx > 0 && nodes[idx - 1].nodeType === Node.TEXT_NODE ? nodes[idx - 1].nodeValue : '';
          const rankNum = m[1].slice(1);
          if (/第\s*$/.test(prevText)) node.textContent = rankNum;
          else if (/(?:位列|排名|为|是)\s*$/.test(prevText)) node.textContent = m[1];
          else node.textContent = `排名第 ${rankNum}`;
        } else if (/^matches overview$/i.test(txt) && node.getAttribute && node.getAttribute('href') === '/matches') {
          node.textContent = '比赛总览';
        }
      }
    }

    function rebuild(el, zh, parts) {
      const nodes = buildNodes(zh, parts);
      if (!nodes) return false;
      normalizeFaqLinks(el, nodes);
      for (const n of nodes) {
        if (n.nodeType === Node.ELEMENT_NODE) reattachedNodes.add(n);
      }
      el.replaceChildren(...nodes);
      return true;
    }

    // 坏译文校验：空译文、或不含中文且与原文完全一致，拒绝写入缓存。
    function isUntranslated(origText, zh) {
      const norm = (s) => s.replace(PH_RE, '').replace(TERM_MARK_RE, '$1').replace(/\s+/g, ' ').trim();
      const origPlain = norm(origText);
      const zhPlain = norm(zh);
      if (!zhPlain) return true;
      if (!/[\u4e00-\u9fff]/.test(zhPlain) && origPlain.toLowerCase() === zhPlain.toLowerCase()) return true;
      return false;
    }

    // —— 转会动态：常见句式用模板改语序，模板不认识的句子交给机翻 ——
    const TRANSFER_TEMPLATES = [
      [/^⟦0⟧ transfers from ⟦1⟧ to ⟦2⟧ as coach$/, '⟦0⟧ 从 ⟦1⟧ 转会至 ⟦2⟧ 担任教练'],
      [/^⟦0⟧ transfers from ⟦1⟧ to ⟦2⟧$/, '⟦0⟧ 从 ⟦1⟧ 转会至 ⟦2⟧'],
      [/^⟦0⟧ joins ⟦1⟧ as coach$/, '⟦0⟧ 加入 ⟦1⟧ 担任教练'],
      [/^⟦0⟧ joins ⟦1⟧$/, '⟦0⟧ 加入 ⟦1⟧'],
      [/^⟦0⟧ is benched on ⟦1⟧$/, '⟦0⟧ 在 ⟦1⟧ 被移至替补'],
      [/^⟦0⟧ parts ways with ⟦1⟧ as coach$/, '⟦0⟧ 卸任 ⟦1⟧ 教练'],
      [/^⟦0⟧ parts ways with ⟦1⟧$/, '⟦0⟧ 与 ⟦1⟧ 分道扬镳'],
    ];
    const TRANSFER_SEL = '.transfer-movement';

    // ===================== 16 桶分片合并缓存（真 LRU + 字节上限 + 防跨页复活） =====================
    const BUCKET_MAX_ENTRIES = 300;
    const BUCKET_MAX_BYTES = 128 * 1024; // 单桶上限 128KB，16 桶全局上限 2MB
    const ENTRY_MAX_BYTES = 32 * 1024;   // 单条上限 32KB，避免单条超大帖冲毁整桶缓存

    const bucketMem = new Array(CACHE_BUCKETS).fill(null);
    // 每桶增量队列：区分 put / delete / 只读 touch（touch 绝不复活其他标签页已清空的键）。
    const pendingBucketOps = Array.from({ length: CACHE_BUCKETS }, () => new Map());
    const dirtyBuckets = new Set();
    let cacheFlushTimer = null;

    // 长段落分块会话内存缓存：局部失败时保留已译分块，点「重试」直接复用而不重复请求，且绝不污染持久化缓存。
    const CHUNK_MEM_MAX = 200;
    const chunkMemCache = new Map();
    function rememberChunk(k, v) {
      chunkMemCache.delete(k);
      chunkMemCache.set(k, v);
      if (chunkMemCache.size > CHUNK_MEM_MAX) {
        const oldest = chunkMemCache.keys().next().value;
        if (oldest !== undefined) chunkMemCache.delete(oldest);
      }
    }

    function isSafeCacheKey(k) {
      return typeof k === 'string' && k !== '__proto__' && k !== 'constructor' && k !== 'prototype';
    }

    function bucketIndex(key) {
      let h = 2166136261;
      for (let i = 0; i < key.length; i++) {
        h ^= key.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return (h >>> 0) & (CACHE_BUCKETS - 1);
    }

    function toNullProtoBucket(raw) {
      const obj = Object.create(null);
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        for (const k of Object.keys(raw)) {
          if (isSafeCacheKey(k) && typeof raw[k] === 'string') obj[k] = raw[k];
        }
      }
      return obj;
    }

    function toPlainBucket(obj) {
      const out = {};
      for (const k of Object.keys(obj)) {
        if (isSafeCacheKey(k)) out[k] = obj[k];
      }
      return out;
    }

    function loadBucket(idx) {
      if (bucketMem[idx]) return bucketMem[idx];
      bucketMem[idx] = toNullProtoBucket(gmGet(bucketKey(idx), null));
      return bucketMem[idx];
    }

    function estimateEntryBytes(k, v) {
      return (String(k).length + String(v).length) * 2 + 16;
    }

    function trimBucket(obj) {
      const keys = Object.keys(obj);
      let totalBytes = 0;
      for (const k of keys) totalBytes += estimateEntryBytes(k, obj[k]);
      let count = keys.length;
      for (let i = 0; i < keys.length && (count > BUCKET_MAX_ENTRIES || totalBytes > BUCKET_MAX_BYTES); i++) {
        const k = keys[i];
        totalBytes -= estimateEntryBytes(k, obj[k]);
        delete obj[k];
        count--;
      }
    }

    function recordBucketOp(idx, k, op) {
      const ops = pendingBucketOps[idx];
      // 先删后插，保证同一防抖周期内 A -> B -> A 的 LRU 访问序严格保持最新。
      ops.delete(k);
      ops.set(k, op);
      dirtyBuckets.add(idx);
      scheduleBucketFlush();
    }

    function flushDirtyBuckets() {
      if (cacheFlushTimer) { clearTimeout(cacheFlushTimer); cacheFlushTimer = null; }
      if (!dirtyBuckets.size) return;
      for (const idx of dirtyBuckets) {
        const ops = pendingBucketOps[idx];
        if (!ops.size) continue;
        // 落盘前按桶重新读取存储，将本标签增量变更合并进去，消除多标签覆写丢失。
        const freshRaw = gmGet(bucketKey(idx), null);
        const merged = toNullProtoBucket(freshRaw);
        let changed = false;
        for (const [k, op] of ops.entries()) {
          if (!isSafeCacheKey(k)) continue;
          if (op.type === 'put') {
            delete merged[k];
            merged[k] = op.value;
            changed = true;
          } else if (op.type === 'delete') {
            if (Object.prototype.hasOwnProperty.call(merged, k)) {
              delete merged[k];
              changed = true;
            }
          } else if (op.type === 'touch') {
            // 只读命中仅调整仍存在键的顺序，绝不复活其他标签页已清空的缓存。
            if (Object.prototype.hasOwnProperty.call(merged, k)) {
              const cur = merged[k];
              delete merged[k];
              merged[k] = cur;
              changed = true;
            }
          }
        }
        ops.clear();
        if (changed) {
          trimBucket(merged);
          gmSet(bucketKey(idx), toPlainBucket(merged));
          bucketMem[idx] = merged;
        } else {
          bucketMem[idx] = merged;
        }
      }
      dirtyBuckets.clear();
    }

    function scheduleBucketFlush() {
      if (cacheFlushTimer) return;
      cacheFlushTimer = setTimeout(flushDirtyBuckets, 1500);
    }

    function cacheGet(k) {
      if (!isSafeCacheKey(k)) return undefined;
      const idx = bucketIndex(k);
      const b = loadBucket(idx);
      if (!Object.prototype.hasOwnProperty.call(b, k)) return undefined;
      const v = b[k];
      const keys = Object.keys(b);
      const pos = keys.indexOf(k);
      // 真 LRU：更新内存访问序；仅当命中的是较旧半区或桶内已有待写变更时才同步刷序落盘，避免纯浏览写风暴。
      delete b[k];
      b[k] = v;
      const existing = pendingBucketOps[idx].get(k);
      if (existing && existing.type === 'put') {
        recordBucketOp(idx, k, existing);
      } else if (pos < Math.ceil(keys.length / 2) || pendingBucketOps[idx].size > 0) {
        recordBucketOp(idx, k, { type: 'touch' });
      }
      return v;
    }

    function cachePut(k, v) {
      if (!isSafeCacheKey(k) || typeof v !== 'string') return;
      if (estimateEntryBytes(k, v) > ENTRY_MAX_BYTES) return;
      const idx = bucketIndex(k);
      const b = loadBucket(idx);
      delete b[k];
      b[k] = v;
      trimBucket(b);
      recordBucketOp(idx, k, { type: 'put', value: v });
    }

    function cacheDelete(k) {
      if (!isSafeCacheKey(k)) return;
      const idx = bucketIndex(k);
      const b = loadBucket(idx);
      if (Object.prototype.hasOwnProperty.call(b, k)) delete b[k];
      recordBucketOp(idx, k, { type: 'delete' });
    }

    onClearCacheHook = () => {
      if (cacheFlushTimer) { clearTimeout(cacheFlushTimer); cacheFlushTimer = null; }
      dirtyBuckets.clear();
      chunkMemCache.clear();
      for (let i = 0; i < CACHE_BUCKETS; i++) {
        bucketMem[i] = null;
        pendingBucketOps[i].clear();
      }
    };

    window.addEventListener('pagehide', flushDirtyBuckets);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushDirtyBuckets();
    });

    // ===================== 极轻量角落错误状态提示（独立 Shadow DOM） =====================
    let toastHost = null;
    let toastDismissed = false;

    function isDarkTheme() {
      const root = document.documentElement;
      const body = document.body;
      const cls = `${(root && root.className) || ''} ${(body && body.className) || ''}`.toLowerCase();
      if (/\b(?:night|dark|theme-dark)\b/.test(cls)) return true;
      if (/\b(?:day|light|theme-light)\b/.test(cls)) return false;
      try {
        if (typeof getComputedStyle === 'function') {
          for (const target of [body, root]) {
            if (!target) continue;
            const bg = getComputedStyle(target).backgroundColor || '';
            const m = bg.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?/);
            if (m && (m[4] === undefined || parseFloat(m[4]) > 0)) {
              const lum = 0.299 * +m[1] + 0.587 * +m[2] + 0.114 * +m[3];
              return lum < 140;
            }
          }
        }
      } catch (e) { /* 默认夜间 */ }
      return true;
    }

    function hideStatusToast() {
      if (toastHost && toastHost.parentNode) toastHost.parentNode.removeChild(toastHost);
      toastHost = null;
    }

    function showStatusToast() {
      if (toastDismissed || !document.body) return;
      if (toastHost && toastHost.isConnected) return;
      const dark = isDarkTheme();
      const host = document.createElement('div');
      host.setAttribute('data-hltv-zh-toast', '1');
      host.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;';
      const shadow = host.attachShadow({ mode: 'open' });

      const styleEl = document.createElement('style');
      styleEl.textContent = dark
        ? `
          .box{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:8px;
            background:#1e242b;color:#e6edf3;border:1px solid #36414d;
            box-shadow:0 6px 20px rgba(0,0,0,.45);font:13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;}
          .btn{cursor:pointer;border-radius:5px;padding:4px 10px;font:12px/1.3 inherit;border:1px solid transparent;}
          .retry{background:#2d6da3;color:#fff;}
          .retry:hover{background:#387db8;}
          .close{background:transparent;color:#9fb0c2;border-color:#3b4754;}
          .close:hover{color:#fff;border-color:#5b6d80;}
        `
        : `
          .box{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:8px;
            background:#ffffff;color:#1f2328;border:1px solid #d0d7de;
            box-shadow:0 6px 20px rgba(31,35,40,.14);font:13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;}
          .btn{cursor:pointer;border-radius:5px;padding:4px 10px;font:12px/1.3 inherit;border:1px solid transparent;}
          .retry{background:#2d6da3;color:#fff;}
          .retry:hover{background:#245a87;}
          .close{background:#f6f8fa;color:#57606a;border-color:#d0d7de;}
          .close:hover{background:#eaeef2;color:#1f2328;}
        `;

      const box = document.createElement('div');
      box.className = 'box';
      box.setAttribute('role', 'status');

      const msg = document.createElement('span');
      msg.textContent = '新闻翻译暂时连接失败';

      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'btn retry';
      retryBtn.textContent = '重试';
      retryBtn.addEventListener('click', () => {
        resetCircuitAndRetry();
      });

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'btn close';
      closeBtn.textContent = '关闭';
      closeBtn.addEventListener('click', () => {
        toastDismissed = true;
        hideStatusToast();
      });

      box.appendChild(msg);
      box.appendChild(retryBtn);
      box.appendChild(closeBtn);
      shadow.appendChild(styleEl);
      shadow.appendChild(box);
      document.body.appendChild(host);
      toastHost = host;
    }

    // ===================== 必应机翻客户端（单飞锁 + 302 适配 + 退避熔断） =====================
    const MT_AVAILABLE = typeof GM_xmlhttpRequest === 'function';

    function http(opts) {
      if (typeof GM_xmlhttpRequest !== 'function') {
        return Promise.reject(new Error('没有可用的跨域请求方式'));
      }
      return new Promise((resolve, reject) => GM_xmlhttpRequest({
        ...opts,
        anonymous: true,
        timeout: opts.timeout || 20000,
        onload: (r) => resolve({
          status: r.status,
          text: r.responseText || '',
          finalUrl: r.finalUrl || opts.url,
        }),
        onerror: (e) => reject(new Error(`网络请求失败${e && e.error ? `：${e.error}` : ''}`)),
        ontimeout: () => reject(new Error('网络请求超时')),
        onabort: () => reject(new Error('网络请求中止')),
      }));
    }

    const FAIL_THRESHOLD = 3;
    const CIRCUIT_COOLDOWN_MS = 60 * 1000;
    const BACKOFF_BASE_MS = 400;
    const BACKOFF_MAX_MS = 4000;

    let bingAuth = null;
    let bingAuthPromise = null;
    let consecutiveFails = 0;
    let circuitUntil = 0;

    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const isCircuitOpen = () => circuitUntil > Date.now();

    function recordSuccess() {
      consecutiveFails = 0;
      circuitUntil = 0;
      toastDismissed = false;
      hideStatusToast();
    }

    function recordFailure() {
      consecutiveFails++;
      if (consecutiveFails >= FAIL_THRESHOLD) {
        circuitUntil = Date.now() + CIRCUIT_COOLDOWN_MS;
        showStatusToast();
      }
    }

    function resolveBingOrigin(finalUrl) {
      try {
        const u = new URL(finalUrl || 'https://www.bing.com/translator');
        if (u.protocol === 'https:' && /(?:^|\.)bing\.com$/i.test(u.hostname)) return u.origin;
      } catch (e) { /* 回退默认域名 */ }
      return 'https://www.bing.com';
    }

    // 单飞锁：并发请求共享同一份鉴权拉取 Promise，并根据 finalUrl 锁定实际落点域名（兼容大陆 302 → cn.bing.com）。
    function getBingAuth() {
      if (bingAuth && Date.now() - bingAuth.at < 30 * 60 * 1000) return Promise.resolve(bingAuth);
      if (bingAuthPromise) return bingAuthPromise;
      bingAuthPromise = (async () => {
        const r = await http({
          method: 'GET',
          url: 'https://www.bing.com/translator',
          headers: { Referer: 'https://www.bing.com/translator' },
        });
        if (r.status < 200 || r.status >= 300 || !r.text) {
          throw new Error(`必应翻译页面异常：HTTP ${r.status}`);
        }
        const ig = r.text.match(/IG:"([A-F0-9]+)"/);
        const ap = r.text.match(/params_AbusePreventionHelper\s*=\s*\[(\d+),"([^"]+)"/);
        if (!ig || !ap) throw new Error('解析必应翻译页面失败');
        const iid = (r.text.match(/data-iid="(translator\.[\d.]+)"/) || [, 'translator.5023'])[1];
        const origin = resolveBingOrigin(r.finalUrl);
        bingAuth = { IG: ig[1], IID: iid, key: ap[1], token: ap[2], origin, at: Date.now() };
        return bingAuth;
      })().finally(() => { bingAuthPromise = null; });
      return bingAuthPromise;
    }

    async function bingTranslate(text, retry = true) {
      if (isCircuitOpen()) throw new Error('机翻熔断冷却中');
      let a;
      try {
        a = await getBingAuth();
      } catch (e) {
        recordFailure();
        throw e;
      }
      let r;
      try {
        r = await http({
          method: 'POST',
          url: `${a.origin}/ttranslatev3?isVertical=1&IG=${a.IG}&IID=${a.IID}`,
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Referer: `${a.origin}/translator`,
          },
          data: new URLSearchParams({ fromLang: 'auto-detect', to: 'zh-Hans', text, token: a.token, key: a.key }).toString(),
        });
      } catch (e) {
        recordFailure();
        throw e;
      }

      if (r.status >= 200 && r.status < 300 && r.text) {
        let j = null;
        try { j = JSON.parse(r.text); } catch (e) { /* 非 JSON 视为失败 */ }
        const out = Array.isArray(j) && j[0] && Array.isArray(j[0].translations)
          && j[0].translations[0] && typeof j[0].translations[0].text === 'string'
          ? j[0].translations[0].text
          : null;
        if (out !== null) {
          recordSuccess();
          return out;
        }
      }

      recordFailure();
      if (retry && !isCircuitOpen()) {
        // 指数退避后仅清掉已失效的 auth 对象（避免踩掉并发刚刷新的新 token）再重试一次。
        const delay = Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * (2 ** Math.min(Math.max(0, consecutiveFails - 1), 3)));
        await sleep(delay);
        if (isCircuitOpen()) throw new Error('机翻熔断冷却中');
        if (bingAuth === a) bingAuth = null;
        return bingTranslate(text, false);
      }
      throw new Error(`必应翻译返回异常：${r.status} ${String(r.text).slice(0, 120)}`);
    }

    // 单次请求上限约 1000 字符，严格按 <= 900 切分，且绝不拆断 {{...}} 与 ⟦n⟧ 原子。
    const MAX_CHARS = 900;
    const ATOM_RE = /(\{\{[^{}]+\}\}|⟦\d+⟧)/g;

    function tokenizeForSplit(text) {
      const tokens = [];
      let last = 0;
      let m;
      ATOM_RE.lastIndex = 0;
      while ((m = ATOM_RE.exec(text))) {
        if (m.index > last) {
          const plain = text.slice(last, m.index);
          const parts = plain.match(/\s+|\S+/g) || [];
          for (const p of parts) tokens.push({ s: p, atomic: false });
        }
        tokens.push({ s: m[0], atomic: true });
        last = ATOM_RE.lastIndex;
      }
      if (last < text.length) {
        const plain = text.slice(last);
        const parts = plain.match(/\s+|\S+/g) || [];
        for (const p of parts) tokens.push({ s: p, atomic: false });
      }
      return tokens;
    }

    function splitForMT(text, maxChars = MAX_CHARS) {
      if (text.length <= maxChars) return [text];
      const tokens = tokenizeForSplit(text);
      // 先按句末标点+空白归组为句子，尽量保持语义完整。
      const sentences = [];
      let curSent = [];
      for (let i = 0; i < tokens.length; i++) {
        const tk = tokens[i];
        curSent.push(tk);
        const next = tokens[i + 1];
        if (!tk.atomic && /[.!?]["')\]]*$/.test(tk.s) && next && !next.atomic && /^\s+$/.test(next.s)) {
          curSent.push(next);
          i++;
          sentences.push(curSent);
          curSent = [];
        }
      }
      if (curSent.length) sentences.push(curSent);

      const chunks = [];
      let cur = '';
      const flushCur = () => { if (cur) { chunks.push(cur); cur = ''; } };

      const pushToken = (tk) => {
        if (cur.length + tk.s.length <= maxChars) {
          cur += tk.s;
          return;
        }
        if (tk.atomic) {
          flushCur();
          cur = tk.s;
          if (cur.length >= maxChars) flushCur();
          return;
        }
        if (tk.s.length <= maxChars) {
          flushCur();
          cur = tk.s;
          return;
        }
        // 超长无空格普通词：按剩余空间分片，严格不超过 maxChars。
        let rest = tk.s;
        if (cur) flushCur();
        while (rest.length > maxChars) {
          chunks.push(rest.slice(0, maxChars));
          rest = rest.slice(maxChars);
        }
        cur = rest;
      };

      for (const sent of sentences) {
        const sentStr = sent.map((t) => t.s).join('');
        if (sentStr.length <= maxChars) {
          if (cur.length + sentStr.length <= maxChars) {
            cur += sentStr;
          } else {
            flushCur();
            cur = sentStr;
          }
        } else {
          for (const tk of sent) pushToken(tk);
        }
      }
      flushCur();
      return chunks;
    }

    async function translateLong(t) {
      if (t.length <= MAX_CHARS) {
        return { text: await bingTranslate(t), partial: false };
      }
      const chunks = splitForMT(t, MAX_CHARS);
      const translated = [];
      let failed = false;
      for (const c of chunks) {
        if (chunkMemCache.has(c)) {
          translated.push(chunkMemCache.get(c));
          continue;
        }
        if (isCircuitOpen()) {
          failed = true;
          break;
        }
        try {
          const zhChunk = await bingTranslate(c);
          rememberChunk(c, zhChunk);
          translated.push(zhChunk);
        } catch (e) {
          console.warn('[hltv-zh] 长段落分块翻译失败', e);
          failed = true;
          break;
        }
      }
      // 仅在全部分块均成功时回填 DOM，局部失败时保留已译分块在内存中供「重试」直接复用，
      // 避免把半中半英写回 DOM 后因含中文而被永久锁死重试。
      if (failed || translated.length !== chunks.length) {
        throw new Error('长段落部分分块翻译失败，已保留已译分块待重试');
      }
      return { text: translated.join(''), partial: false };
    }

    // 多条短文本用换行拼成一次请求，按行拆回；仅在服务正常但行数失配时降级逐条翻译，
    // 网络/鉴权异常绝不拆成多条轰炸接口。
    async function translateBatch(texts) {
      if (isCircuitOpen()) return texts.map(() => null);
      if (texts.length > 1) {
        let joinedZh;
        try {
          joinedZh = await bingTranslate(texts.join('\n'));
        } catch (e) {
          console.warn('[hltv-zh] 批量机器翻译失败', e);
          return texts.map(() => null);
        }
        const lines = joinedZh.split('\n');
        if (lines.length === texts.length) {
          return lines.map((line) => ({ text: line, partial: false }));
        }
      }
      const out = [];
      for (const t of texts) {
        if (isCircuitOpen()) {
          out.push(null);
          continue;
        }
        try {
          out.push(await translateLong(t));
        } catch (e) {
          console.warn('[hltv-zh] 机器翻译失败', e);
          out.push(null);
        }
      }
      return out;
    }

    // ===================== 机翻队列、并发控制、重试池与两阶段读写回填 =====================
    const MT_CONCURRENCY = 2;
    const BRIEFING_DEBOUNCE_MS = 500;

    const seenBlocks = new WeakSet();
    const retryTargets = new Set();
    const briefingTimers = new WeakMap();

    let mtQueue = [];
    let mtTimer = null;
    const pendingBatches = [];
    let activeWorkers = 0;

    // 排除侧栏 RECENT ACTIVITY 中的比赛对阵讨论项（避免队名与 vs 被机翻破坏）。
    function isMatchActivityTopic(el, plainText) {
      if (!el.matches || !el.matches('.activity .topic')) return false;
      if (el.closest && el.closest('a[href^="/matches/"]')) return true;
      return /^[^:?!,]{1,45}\s+vs\.?\s+[^:?!,]{1,45}$/i.test(plainText.trim());
    }

    function enqueueForMT(el) {
      if (!el || !el.isConnected || seenBlocks.has(el)) return;
      if (el.closest && el.closest('[contenteditable], textarea, footer')) return;
      seenBlocks.add(el);
      const { text, parts } = serialize(el);
      // 行内子元素先入队，再判断本段是否有可译文字（如 FAQ 外层 span 只包着一个内层 span）。
      for (const c of parts) {
        if (c.nodeType === Node.ELEMENT_NODE && INLINE_TEXT.has(c.tagName)) mtEnqueue(c);
      }
      const plain = text.replace(PH_RE, '').replace(TERM_MARK_RE, '');
      if (isMatchActivityTopic(el, plain)) return;
      if ((plain.match(/[A-Za-z]/g) || []).length < 3 || /[\u4e00-\u9fff]/.test(plain)) return;

      const cached = cacheGet(text);
      if (cached !== undefined) {
        if (!isUntranslated(text, cached) && rebuild(el, cached, parts)) return;
        // 若缓存条目损坏或占位符不匹配，清除坏缓存并允许重新翻译。
        cacheDelete(text);
      }

      mtQueue.push({ el, text });
      if (!mtTimer) mtTimer = setTimeout(mtFlush, 300);
    }

    function mtEnqueue(el) {
      if (!el || !el.isConnected) return;
      if (el.closest && el.closest('[contenteditable], textarea, footer')) return;
      // 战队页 AI 摘要有逐词打字动画（span.brainbriefing-word），先防抖等文字稳定再序列化入队。
      if (el.matches && (el.matches('.brainbriefing-item') || (el.querySelector && el.querySelector(FLATTEN)))) {
        if (seenBlocks.has(el)) return;
        const prev = briefingTimers.get(el);
        if (prev) clearTimeout(prev);
        briefingTimers.set(el, setTimeout(() => {
          briefingTimers.delete(el);
          enqueueForMT(el);
        }, BRIEFING_DEBOUNCE_MS));
        return;
      }
      enqueueForMT(el);
    }

    // 读/写两阶段分离回填：Phase 1 批量读取 DOM 序列化，Phase 2 校验并统一写入，消除强制同步布局抖动。
    // 同时严格保证：仅当占位符完整、成功回填且非未译/局部残缺译文时，才写入持久化缓存（防坏译文投毒）。
    function applyBatchResults(batchTexts, results, groups) {
      // Phase 1：纯读阶段（收集所有仍连接且文本未变的候选元素）
      const snapshots = [];
      for (let i = 0; i < batchTexts.length; i++) {
        const key = batchTexts[i];
        const items = groups.get(key) || [];
        const entry = results[i];
        const zh = entry && typeof entry.text === 'string' ? entry.text.trim() : '';
        const partial = !!(entry && entry.partial);

        if (!zh || isUntranslated(key, zh)) {
          for (const it of items) {
            seenBlocks.delete(it.el);
            if (it.el.isConnected) retryTargets.add(it.el);
          }
          continue;
        }

        const readyItems = [];
        for (const it of items) {
          if (!it.el.isConnected) {
            seenBlocks.delete(it.el);
            continue;
          }
          const cur = serialize(it.el);
          if (cur.text === it.text) {
            readyItems.push({ el: it.el, parts: cur.parts });
          } else {
            // 页面在翻译等待期间改写了内容，回滚锁以便重新翻译最新内容。
            seenBlocks.delete(it.el);
            retryTargets.add(it.el);
          }
        }
        snapshots.push({ key, zh, partial, readyItems });
      }

      // Phase 2：校验与纯写阶段
      for (const snap of snapshots) {
        let appliedCount = 0;
        let failedVerify = false;
        for (const target of snap.readyItems) {
          if (rebuild(target.el, snap.zh, target.parts)) {
            appliedCount++;
            retryTargets.delete(target.el);
          } else {
            failedVerify = true;
            seenBlocks.delete(target.el);
            retryTargets.add(target.el);
          }
        }
        // 仅当未出现占位符校验失败、至少成功回填 1 处且非局部残缺结果时，才落盘缓存。
        if (!failedVerify && appliedCount > 0 && !snap.partial) {
          cachePut(snap.key, snap.zh);
        }
      }
    }

    function checkIdleFailureToast() {
      if (activeWorkers > 0 || pendingBatches.length > 0 || mtTimer || mtQueue.length > 0) return;
      for (const el of retryTargets) {
        if (!el || !el.isConnected) retryTargets.delete(el);
      }
      if (retryTargets.size > 0 && consecutiveFails > 0) showStatusToast();
    }

    function pumpBatchWorkers() {
      while (activeWorkers < MT_CONCURRENCY && pendingBatches.length) {
        const job = pendingBatches.shift();
        activeWorkers++;
        (async () => {
          try {
            const res = await translateBatch(job.texts);
            applyBatchResults(job.texts, res, job.groups);
          } finally {
            activeWorkers--;
            pumpBatchWorkers();
            checkIdleFailureToast();
          }
        })();
      }
    }

    function mtFlush() {
      mtTimer = null;
      if (!mtQueue.length) return;
      const groups = new Map();
      for (const it of mtQueue) {
        if (!it.el.isConnected) { seenBlocks.delete(it.el); continue; }
        if (!groups.has(it.text)) groups.set(it.text, []);
        groups.get(it.text).push(it);
      }
      mtQueue = [];

      const batches = [];
      let cur = [];
      let len = 0;
      for (const t of groups.keys()) {
        // 超长文本或自带换行符的文本单独成批，避免多行合并时发生行数错位。
        if (t.length > MAX_CHARS || t.includes('\n')) {
          batches.push([t]);
          continue;
        }
        if (len + t.length + 1 > MAX_CHARS && cur.length) {
          batches.push(cur);
          cur = [];
          len = 0;
        }
        cur.push(t);
        len += t.length + 1;
      }
      if (cur.length) batches.push(cur);

      for (const texts of batches) {
        pendingBatches.push({ texts, groups });
      }
      pumpBatchWorkers();
    }

    function resetCircuitAndRetry() {
      consecutiveFails = 0;
      circuitUntil = 0;
      toastDismissed = false;
      hideStatusToast();
      const targets = [...retryTargets];
      retryTargets.clear();
      for (const el of targets) {
        if (el && el.isConnected) {
          seenBlocks.delete(el);
          mtEnqueue(el);
        }
      }
      if (MT_ON && MT_AVAILABLE && document.body) scanBlocks(document.body);
    }

    function handleTransfer(el) {
      if (seenBlocks.has(el)) return;
      const { text, parts } = serialize(el);
      for (const [re, tpl] of TRANSFER_TEMPLATES) {
        if (re.test(text)) {
          seenBlocks.add(el);
          rebuild(el, tpl, parts);
          return;
        }
      }
      if (MT_ON && MT_AVAILABLE) mtEnqueue(el);
    }

    function scanBlocks(root) {
      if (!root || (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE)) return;
      // AI 摘要逐词追加时，MO 收到的是子 span.brainbriefing-word，需回溯刷新宿主 .brainbriefing-item 防抖。
      if (MT_ON && MT_AVAILABLE && root.nodeType === Node.ELEMENT_NODE && root.matches && root.matches(FLATTEN)) {
        const host = root.closest('.brainbriefing-item');
        if (host) mtEnqueue(host);
        return;
      }
      const pick = (sel) => {
        const out = root.querySelectorAll ? [...root.querySelectorAll(sel)] : [];
        if (root.matches && root.matches(sel)) out.unshift(root);
        return out;
      };
      pick(TRANSFER_SEL).forEach(handleTransfer);
      if (MT_ON && MT_AVAILABLE) pick(MT_TARGETS).forEach(mtEnqueue);
    }

    // 首次全页遍历，并移交早期去广告子树 MO 为单一合并观察器。
    if (typeof detachEarlyAdObserver === 'function') detachEarlyAdObserver();
    walk(document.body);

    // ===================== 单一合并子树 MutationObserver =====================
    // 合并处理动态去广告空壳与动态翻译，采用 rAF + setTimeout 双保险调度、队列上限保护与祖先去重，
    // 避免后台标签页 rAF 暂停导致 queue 无限堆积强引用。
    const QUEUE_MAX = 2000;
    let queue = new Set();
    let rafId = null;
    let fallbackTimer = null;

    const clearSchedule = () => {
      if (rafId != null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
      rafId = null;
      if (fallbackTimer != null) clearTimeout(fallbackTimer);
      fallbackTimer = null;
    };

    const dedupeAncestors = (nodes) => {
      const elements = new Set();
      const connected = [];
      for (const n of nodes) {
        if (!n || !n.isConnected) continue;
        if (n.nodeType === Node.ELEMENT_NODE) elements.add(n);
        connected.push(n);
      }
      const out = [];
      for (const n of connected) {
        let p = n.parentElement;
        let covered = false;
        while (p) {
          if (elements.has(p)) { covered = true; break; }
          p = p.parentElement;
        }
        if (!covered) out.push(n);
      }
      return out;
    };

    const flush = () => {
      clearSchedule();
      const raw = queue;
      queue = new Set();
      const items = dedupeAncestors(raw);
      for (const n of items) {
        if (!n.isConnected) continue;
        if (AD_ON && hideAdShells && n.nodeType === Node.ELEMENT_NODE) hideAdShells(n);
        walk(n);
      }
    };

    const scheduleFlush = () => {
      if (rafId != null || fallbackTimer != null) return;
      if (typeof requestAnimationFrame === 'function' && document.visibilityState !== 'hidden') {
        rafId = requestAnimationFrame(flush);
      }
      fallbackTimer = setTimeout(flush, 250);
    };

    const enqueueMutationNode = (n) => {
      if (!n || !n.isConnected) return;
      if (n.nodeType === Node.ELEMENT_NODE && reattachedNodes.has(n)) {
        reattachedNodes.delete(n);
        return;
      }
      if (n.nodeType === Node.ELEMENT_NODE && n.getAttribute && n.getAttribute('data-hltv-zh-toast')) return;
      queue.add(n);
      if (queue.size > QUEUE_MAX) {
        // 清理已脱离 DOM 的陈旧引用；若仍超上限则降级为单次全页补扫。
        for (const old of queue) {
          if (!old.isConnected) queue.delete(old);
        }
        if (queue.size > QUEUE_MAX) {
          queue.clear();
          if (document.body) queue.add(document.body);
        }
      }
    };

    new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === 'characterData') enqueueMutationNode(m.target);
        else m.addedNodes.forEach(enqueueMutationNode);
      }
      if (queue.size) scheduleFlush();
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hltvZhMain, { once: true });
  else hltvZhMain();
})();
