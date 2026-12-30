/*
 * Copyright (C) 2026 FoE-Helper team - All Rights Reserved
 * Copyright (C) 2026 Forge Hammer
 * Licensed under AGPL - see LICENSE.md for details.
*/

(function () {

let DuplicateWarning = (helperDetected=true) => {
	let div = document.createElement('div');
	div.innerHTML = `<div id="HelperWarning" style="position:fixed;top:0;left:0;width:100%;height:100%;background-color:#000000cc;color:white;z-index:9999999999;display:flex;align-items:center;justify-content:center;font-size:2rem;text-align:center;flex-direction:column;">
		<div><h2>${helperDetected ? 'FoE-Helper' : 'Hammer duplicate'} detected!!! </h2> Please remove or deactivate for proper functionality of Forge Hammer in your extension settings!<br>
		See <a href="https://github.com/outoftheline/forge-hammer/wiki/Switching-from-FoE-Helper-to-Forge-Hammer" target="_blank">here</a> for more information - see below to access extension settings:</div>
		<div style="display: grid;grid-template-columns: 1fr 1fr;grid-gap: 1rem;margin-top: 1rem;">
		<span>Brave </span><span>brave://extensions/</span>
		<span>Chrome </span><span>chrome://extensions/</span>
		<span>Edge </span><span>edge://extensions/</span>
		<span>Opera </span><span>opera://extensions/</span>
		<span>Firefox </span><span>about:addons</span>
		</div></br>
		<button onclick="document.getElementById('HelperWarning').remove()" style="font-size: 2rem;">Close Overlay</button>
	</div>`;
	document.body.appendChild(div);
}

const duplicateDetected = !!(
	window.ExtbaseData ||
	window.FH?.Basedata
);

if (duplicateDetected) {
	DuplicateWarning(!FH?.BaseData?.isHammer || !window.ExtbaseData?.isHammer || !!window.GetFights);
	return;
}

setTimeout(() => {
	if ((typeof i18n != "undefined" || !!(window.GetFights)) && !duplicateDetected) {
		DuplicateWarning();
	}
}, 5000);

FH.BaseData = JSON.parse(FH.Storage.getItem("ExtBaseData")||"{}");
FH.BaseData.isHammer = true;
FH.extUrl = FH.BaseData.extUrl;


let ExistenceConfirmed = async (varlist)=>{
	varlist = varlist.split('||')
	return new Promise((resolve, reject) => {
		let timer = () => {
			let doResolve = true;
			for (let x of varlist ) {
				if (x.substr(0,2) == '$(' && eval(x).length === 0) { // jQuery object
					doResolve = false
					//console.log(x+' not yet defined');
					break;
				}
				if (eval('typeof '+x) === 'undefined' || eval(x) === null || eval(x) === undefined) { // normal var
					doResolve = false
					//console.log(x+' not yet defined');
					break;
				}
			}
			if (doResolve) 
				resolve();
			else 
				setTimeout(timer, 100);
		};
		timer();
	});
};

{
	// jQuery detection
	let intval = -1;
	function checkForJQuery() {
		if (typeof jQuery !== 'undefined') {
			clearInterval(intval);
			window.dispatchEvent(new CustomEvent('forgehammer#jQuery-loaded'));
		}
	}
	intval = setInterval(checkForJQuery, 1);
}

FH.ActiveMap = 'main';
FH.LastMapPlayerID = null;
FH.Player = {
	ID:0,
	Name:null,
	Avatar:null,
}
FH.Guild = {
	ID:0,
	Permission:0,
}
FH.World = window.location.hostname.split('.')[0];
FH.CurrentEra = null;
FH.CurrentEraID = null;
FH.Goods={
	Data: {},
	List:{},
}
FH.Players = {
	Dict: {},
	NeighborsUpdated : false,
	GuildUpdated : false,
	FriendsUpdated : false,
};
FH.RessourceStock = [];
FH.StartUpDone = new Promise(resolve => 
		window.addEventListener('forgehammer#StartUpDone', resolve, {once: true, passive: true}));

FH.Links = {
	Player:{
		scoredb: 'https://foe.scoredb.io/__world__/Player/__playerid__',
		foestats: 'https://foestats.com/__server__/__world__/players/__playerid__'
	},
	Guild:{
		scoredb: 'https://foe.scoredb.io/__world__/Guild/__guildid__',
		foestats: 'https://foestats.com/__server__/__world__/guilds/__guildid__'
	},
	Building: 'https://forgeofempires.fandom.com/wiki/__buildingid__',
	Icon: '<svg xmlns="http://www.w3.org/2000/svg" width="22pt" height="22pt" viewBox="0 0 22 22"><g><path id="fham-external-link-icon" d="M 13 0 L 13 2 L 18.5625 2 L 6.28125 14.28125 L 7.722656 15.722656 L 20 3.4375 L 20 9 L 22 9 L 22 0 Z M 0 4 L 0 22 L 18 22 L 18 9 L 16 11 L 16 20 L 2 20 L 2 6 L 11 6 L 13 4 Z M 0 4 "/></g></svg>',
	InnoCDN: 'https://foede.innogamescdn.com/',
}

let GameTime = {
	Offset: 0,
	set:(time)=>{
		GameTime.Offset = time-moment().unix();
	},	
	get:()=> moment().unix() + GameTime.Offset,
	moment:(t) => t ? moment.unix(t - GameTime.Offset) : moment.unix(GameTime.get()),
	diff: (time) => time ? moment.unix(time).diff((GameTime.moment())) : null
}

// Language file keys holding a moment format -> storage key of the user's own choice (see FH.DateFormat).
// Cached for performance reasons
const DateFormatKeys = {
	Date:          'DateFormatLong',
	DateShort:     'DateFormatShort',
	DateTime:      'DateTimeFormatLong',
	DateTimeShort: 'DateTimeFormatShort'
};
let dateFormatCache = {};

let TranslationData = null;

/** Language file lookup without the date/time format override */
let tRaw = (key) => {
	return FH.Translation.tempData?.[key]?.s || FH.Translation.tempData?.[key] || TranslationData[key]?.s || TranslationData[key] || key;
}

let t = (key) => {
	let storageKey = DateFormatKeys[key];

	if (storageKey) {
		let custom = dateFormatCache[key] ??= (FH.Storage.getItem(storageKey) || '');
		if (custom) return custom;
	}

	return tRaw(key);
}

/**
 * (Re-)loads the translation data for the given language
 * @param {string} lng - language code, e.g. 'en', 'de'
 */
let LoadLanguage = async (lng) => {
	try {
		// load english fallback
		let data = await fetch(FH.extUrl + 'js/web/_languages/json/en.json').then(res=>res.json()).catch(()=>({}));

		//overload with gui language
		if (lng !== 'en')
			Object.assign(data, await fetch(FH.extUrl + 'js/web/_languages/json/' + lng + '.json').then(res=>res.json()).catch(()=>({})));

		TranslationData = data;
		FH.BaseData.GuiLng = lng;
		Main.Language = lng;

		window.dispatchEvent(new CustomEvent('forgehammer#language-changed'));
	} catch (err) {
		console.error('translation loading error:', err);
	}
};
FH.LoadLanguage = LoadLanguage;

LoadLanguage(FH.BaseData.GuiLng);

FH.t = t;

/**
 * User selectable date/time formats, see Settings.DateTimeFormats().
 */
let DateFormat = {
	Types: {
		dateShort:     {storage: 'DateFormatShort',     fallback: 'DateShort'},
		dateLong:      {storage: 'DateFormatLong',      fallback: 'Date'},
		dateTimeShort: {storage: 'DateTimeFormatShort', fallback: 'DateTimeShort'},
		dateTimeLong:  {storage: 'DateTimeFormatLong',  fallback: 'DateTime'}
	},

	/** @returns {string} moment format string of the given type, the user's choice when there is one */
	get: (type) => FH.t((DateFormat.Types[type] || DateFormat.Types.dateTimeLong).fallback),

	/** @returns {string} the language file's format of the given type, ignoring the user's choice */
	default: (type) => tRaw((DateFormat.Types[type] || DateFormat.Types.dateTimeLong).fallback),

	/** Drops the cached user formats, so the next lookup reads them again */
	clearCache: () => { dateFormatCache = {}; },

	/**
	 * @param value anything moment() accepts - seconds have to be converted by the caller
	 * @param type key of DateFormat.Types
	 * @returns {string}
	 */
	format: (value, type = 'dateTimeLong') => moment(value).format(DateFormat.get(type))
};
FH.DateFormat = DateFormat;

document.addEventListener("DOMContentLoaded", function () {
	// note current world
	//FH.World = window.location.hostname.split('.')[0];
	FH.Storage.setItem('current_world', FH.World);

	// register resize functions
	window.addEventListener('resize', () => {
		Main.ResizeFunctions();
	});

	// Detect and process fullscreen
	$(document).on('webkitfullscreenchange mozfullscreenchange fullscreenchange', function () {
		if (!window.screenTop && !window.screenY) {
			FH.HTML.LeaveFullscreen();
		} else {
			FH.HTML.EnterFullscreen();
		}
	});
});

(function () {
	let MainMenuLoaded = false;

	// globale Handler
	// die Gebäudenamen übernehmen
	/* removed as inno changed city entity loading
	FH.proxy.addMetaHandler('city_entities', (xhr, postData) => {
		let EntityArray = JSON.parse(xhr.responseText);
		Main.CityEntities = Object.assign({}, ...EntityArray.map((x) => ({ [x.id]: x })));
		Main.correctBuildingType()
		Main.Inactives.check();
	});
	*/
	FH.proxy.addMetaHandler('building_entity_lookup', (xhr, postData) => {
		let buildingUrlsRaw = JSON.parse(xhr.responseText || "[]");
		let buildingUrls = Object.assign({}, ...buildingUrlsRaw.map((x) => ({ [x.identifier.replace("building_entity_","")]: {url: x.url, hash: x.url.replace(/.*?([^-]+$)/gm,"$1")} })));
		setTimeout(()=>{
			Main.CityEntityBuilder(buildingUrls).catch(error => {
				console.error('Forge Hammer: CityEntityBuilder failed', error);
			});
		},500);
	});

	// Building-Upgrades - OLD!!!
	FH.proxy.addMetaHandler('building_upgrades', (xhr, postData) => {
		let BuildingUpgradesArray = JSON.parse(xhr.responseText);
		Main.BuildingUpgrades = Object.assign({}, ...BuildingUpgradesArray.map((x) => ({ [x.upgradeItem.id]: x })));
		Kits.CreateUpgradeSchemes();
	});

	// Building-Upgrade-Paths - NEW!!!
	FH.proxy.addMetaHandler('building_upgrade_paths', (xhr, postData) => {
		let data = JSON.parse(xhr.responseText);
		Main.BuildingUpgradePaths = Object.assign({}, ...data.map((x) => ({ [x.baseBuildingId]: x })));
		Kits.CreateUpgradeSchemes();
	});

	// Building-Sets
	FH.proxy.addMetaHandler('building_sets', (xhr, postData) => {
		let BuildingSetsArray = JSON.parse(xhr.responseText);
		Main.BuildingSets = Object.assign({}, ...BuildingSetsArray.map((x) => ({ [x.id]: x })));
	});

	// Building-Chains
	FH.proxy.addMetaHandler('building_chains', (xhr, postData) => {
		let BuildingChainsArray = JSON.parse(xhr.responseText);
		Main.BuildingChains = Object.assign({}, ...BuildingChainsArray.map((x) => ({ [x.id]: x })));
	});

	// Selection-Kits
	FH.proxy.addMetaHandler('selection_kits', (xhr, postData) => {
		let SelectKitsArray = JSON.parse(xhr.responseText);
		Main.SelectionKits = Object.assign({}, ...SelectKitsArray.map((x) => ({ [x.selectionKitId]: x })));
		Kits.CreateUpgradeSchemes();
	});
	FH.proxy.addMetaHandler("building_families", (xhr,postData) => {
		Main.BuildingFamilyLimits = JSON.parse(xhr.responseText)?.families;
	})	
	// Allies
	FH.proxy.addMetaHandler('allies', (xhr, postData) => {
		Main.Allies.setMeta(JSON.parse(xhr.responseText));
	});

	FH.proxy.addMetaHandler('ally_rarities', (xhr, postData) => {
		Main.Allies.setRarities(JSON.parse(xhr.responseText));
	});

	FH.proxy.addMetaHandler('ally_types', (xhr, postData) => {
		Main.Allies.setTypes(JSON.parse(xhr.responseText));
	});

	FH.proxy.addHandler('AllyService', 'getAllies', (data, postData) => {
		Main.Allies.getAllies(data.responseData);
		
		if (!Settings.GetSetting('ShowAllyList')) return;
		if (postData[0].requestMethod == 'getAllies') Main.Allies.showAllyList();
	});
	FH.proxy.addHandler('AllyService', 'getAssignedAllies', (data, postData) => {
		Main.Allies.getAllies(data.responseData);
	});
	FH.proxy.addHandler('AllyService', 'updateAlly', (data, postData) => {
		Main.Allies.buildingBoostSums = [];
		Main.Allies.updateAlly(data.responseData);
	});
	FH.proxy.addHandler('AllyService', 'addAlly', (data, postData) => {
		Main.Allies.addAlly(data.responseData);
	});
	FH.proxy.addCustomHandler('InventoryUpdated', () => {
		Main.Allies.updateAllyList();
	});
	FH.proxy.addCustomHandler('ResourcesUpdated', () => {
		Main.Allies.updatePlan();
	});
	FH.proxy.addCustomHandler('ActiveMapUpdated', () => {
		$('.MapActivityCheck:not(.ActiveOn'+FH.ActiveMap+")").remove();
		$('.MapActivityHide').hide();
		$('.MapActivityHide.ActiveOn'+FH.ActiveMap).show();

	})

	// Portrait-Mapping für Spieler Avatare
	FH.proxy.addRawHandler((xhr, requestData) => {
		const idx = requestData.url.indexOf("/assets/shared/avatars/Portraits");

		if (idx !== -1) {
			FH.Links.InnoCDN = requestData.url.substring(0, idx + 1);
			let portraits = {};

			$(xhr.responseText).find('portrait').each(function () {
				portraits[$(this).attr('name')] = $(this).attr('src');
			});

			Main.PlayerPortraits = portraits;
		}
	});


	FH.proxy.addHandler('StartupService', 'getData', (data, postData) => {
        	
		moment.locale(FH.t('Local'));
		window.addEventListener("error", function (e) {
			console.error(e.error);
			e.preventDefault();
		});

		// set Player-ID, Guild-ID and name
		Main.StartUp(data.responseData.user_data);

		// check if DB exists
		StrategyPoints.checkForDB(FH.Player.ID);
		EventHandler.checkForDB(FH.Player.ID);
		GuildMemberStat.checkForDB(FH.Player.ID);
		GexStat.checkForDB(FH.Player.ID);
		GuildFights.checkForDB(FH.Player.ID);
		QiProgress.checkForDB(FH.Player.ID);
		Notes.checkForDB(FH.Player.ID);
		GBGActionLog.checkForDB(FH.Player.ID);

		// which tab is active in StartUp Object?
		let vals = {
			getNeighborList: 0,
			getFriendsList: 0,
			getClanMemberList: 0,
		}

		for (let i in data.responseData.socialbar_list) {
			vals.getNeighborList += (data.responseData.socialbar_list[i].is_neighbor ? 1 : 0);
			vals.getFriendsList += (data.responseData.socialbar_list[i].is_friend ? 1 : 0);
			vals.getClanMemberList += (data.responseData.socialbar_list[i].is_guild_member ? 1 : 0);
		}

		Main.UpdatePlayerDict(
			data.responseData.socialbar_list,
			'PlayerList',
			Object.keys(vals).reduce((a, b) => vals[a] > vals[b] ? a : b)
		);

		FH.LastMapPlayerID = FH.Player.ID;
		Main.CityMapData = Object.assign({}, ...data.responseData.city_map.entities.map((x) => ({ [x.id]: x })));
		FH.Goods.List = data.responseData.goodsList;

		CityMap.Main.unlockedAreas = data.responseData.city_map.unlocked_areas;
		CityMap.Main.blockedAreas = data.responseData.city_map.blocked_areas;

		// Unlocked features
		if (data.responseData.unlocked_features) {
			Main.UnlockedFeatures = data.responseData.unlocked_features?.map(function(obj) { return obj.feature; });
		} else {
			$('script').each((i,s)=>{    
				if (!s?.innerHTML.includes("unlockedFeatures")) return
				try {
					let ulf = JSON.parse([...s.innerHTML.matchAll(/(unlockedFeatures:\ )(.*?)(,\n)/gm)][0][2])
					if (Array.isArray(ulf)) Main.UnlockedFeatures = ulf.map(x=>x.feature);
				} catch (e) {

				}
			})
		}

		//A/B Tests
		Main.ABTests=Object.assign({}, ...data.responseData.active_ab_tests.map((x) => ({ [x.test_name]: x })));
	
		Stats.Init();
		FH.Alerts.init();
	});

	//Metadata file links
	FH.proxy.addHandler('StaticDataService', 'getMetadata', (data, postData) => {
		Main.MetaUrls = Object.assign({},...data.responseData.map(x=>( {[x.identifier]: x.url}) ));
	});

	// --------------------------------------------------------------------------------------------------
	// Bonus notieren, enthält tägliche Rathaus FP
	FH.proxy.addHandler('BonusService', 'getBonuses', (data, postData) => {
		Main.BonusService = data.responseData;
	});

	// Limited Bonus (Kraken etc.)
	FH.proxy.addHandler('BonusService', 'getLimitedBonuses', (data, postData) => {
		//Main.SetArkBonus(data.responseData);
	});

	FH.proxy.addHandler('EmissaryService', 'getAssigned', (data, postData) => {
		Main.EmissaryService = data.responseData;
	});

	// QI map
	FH.proxy.addHandler('GuildRaidsMapService', 'getOverview', (data, postData) => {
		FH.HammerBar.removeItem('alertcountdown');
	})

	FH.proxy.addHandler('CityMapService', 'getCityMap', (data, postData) => {
		Main.UpdateActiveMap(data.responseData.gridId);
		FH.HammerBar.removeItem('qiwebhook');

		if (FH.ActiveMap === 'era_outpost' || FH.ActiveMap === 'cultural_outpost' || FH.ActiveMap === 'stellar_city' || FH.ActiveMap === 'guild_raids') {
			CityMap[FH.ActiveMap].data = Object.assign({}, ...data.responseData['entities'].map((x) => ({ [x.id]: x })));
			CityMap[FH.ActiveMap].areas = data.responseData['unlocked_areas'];
			CityMap.checkOutpostBuildings();
		}
	});


	// Stadt wird wieder aufgerufen
	FH.proxy.addHandler('CityMapService', 'getEntities', (data, postData) => {
		if (!postData.map(x=>x.requestData?.[0]).includes('main')) { 
			return;
		}

		FH.LastMapPlayerID = FH.Player.ID;

		if (FH.ActiveMap === 'gg') return; // getEntities wurde in den GG ausgelöst => Map nicht ändern
		Main.UpdateActiveMap('main');

		Main.CityMapData = Object.assign({}, ...data.responseData.map((x) => ({ [x.id]: x })));
		Main.CityMapUpdateEvent.trigger();
		//Main.SetArkBonus2();

		CityMap.OtherPlayer = { mapData: {}, unlockedAreas: null, name: '', eraName: null};
		CityMap.checkOutpostBuildings();
	});


	// main is entered
	FH.proxy.addHandler('AnnouncementsService', 'fetchAllAnnouncements', (data, postData) => {
		Main.UpdateActiveMap('main');
		CityMap.OtherPlayer = { mapData: {}, unlockedAreas: null, name: '', eraName: null};
	});

	// gex is entered
	FH.proxy.addHandler('GuildExpeditionService', 'getOverview', (data, postData) => {
		Main.UpdateActiveMap('gex');
	});

	// GBG is entered
	FH.proxy.addHandler('GuildBattlegroundService', 'getBattleground', (data, postData) => {
		Main.UpdateActiveMap('gg');
	});

	// QI is entered
	FH.proxy.addHandler('GuildRaidsService', 'getState', (data, postData) => {
		if (!data.responseData?.guildRaidsType) return;
		if (data.responseData?.__class__ != "GuildRaidsRunningState") return;
		if (!data.responseData?.endsAt) return;

		Main.UpdateActiveMap('guild_raids');
		CityMap.guild_raids.level = data.responseData.raidInstance?.difficultyLevel;
	});

	// visiting another player
	FH.proxy.addHandler('OtherPlayerService', 'visitPlayer', (data, postData) => {
		Main.UpdateActiveMap('OtherPlayer');
		FH.LastMapPlayerID = data.responseData.other_player.player_id;
		CityMap.OtherPlayer.name = data.responseData.other_player.name;
		CityMap.OtherPlayer.unlockedAreas = data.responseData.city_map.unlocked_areas;
		CityMap.OtherPlayer.mapData = Object.assign({}, ...data.responseData.city_map.entities.map(x => ({ [x.id]: x })));
		CityMap.OtherPlayer.mapDataRaw = Object.assign({}, ...data.responseData.city_map.entities.map(x => ({ [x.id]: x })));
	});

	// move buildings, use self aid kits
	FH.proxy.addHandler('CityMapService', (data, postData) => {
		if (data.requestMethod === 'moveEntity' || data.requestMethod === 'moveEntities' || data.requestMethod === 'updateEntity') {
			if (data.responseData[0]?.player_id != FH.Player.ID) return; // opened another players GB
			Main.UpdateCityMap(data.responseData);
		}
		else if (data.requestMethod === 'placeBuilding') {
			let building = data.responseData[0];
			if (!building?.id) return;

			if (FH.ActiveMap === "cultural_outpost" || FH.ActiveMap === "era_outpost" || FH.ActiveMap === "guild_raids" || FH.ActiveMap === "stellar_city") 
				CityMap[FH.ActiveMap].data[building.id] = building;
			else
				Main.CityMapData[building.id] = building;
		}
		else if (data.requestMethod === 'removeBuilding') {
			let ID = postData[0].requestData[0];
			if (FH.ActiveMap === "cultural_outpost" || FH.ActiveMap === "era_outpost" || FH.ActiveMap === "guild_raids" || FH.ActiveMap === "stellar_city") {
				delete CityMap[FH.ActiveMap].data[ID];
			}
			if (ID && Main.CityMapData[ID]) {
				delete Main.CityMapData[ID];
				if (Main.CityBuildingsData[ID])
					delete Main.CityBuildingsData[ID];
			}
		}
		else return;
		Main.CityMapUpdateEvent.trigger();
	});

	// production is started, collected, aborted
	FH.proxy.addHandler('CityProductionService', (data, postData) => {
		if (!['pickupProduction','pickupAll','startProduction','cancelProduction'].includes(data.requestMethod)) return;
		let Buildings = data.responseData['updatedEntities'];
		if (!Buildings) return
		Main.UpdateCityMap(Buildings)
	});

	// remove a friend
	FH.proxy.addHandler('FriendService', 'deleteFriend', (data, postData) => {
		let FriendID = data.responseData;
		if (FH.Players.Dict[FriendID]) {
			FH.Players.Dict[FriendID]['IsFriend'] = false;
		}

		if ($('#moppelhelper').length === 0) {
			EventHandler.CalcMoppelHelperTable();
		}
	});

	// open a message
	FH.proxy.addHandler('ConversationService', 'getConversation', (data, postData) => {
		Main.UpdatePlayerDict(data.responseData, 'Conversation');
	});

	FH.proxy.addHandler('BattlefieldService', 'startByBattleType', (data, postData) => {

		// battle finished
		if ([901,902].includes(data.responseData.error_code)) {
			return;
		}
		
		// not autobattling in either round 1 or 2
		if (!data.responseData["isAutoBattle"]) {
			FH.HTML.MinimizeBeforeBattle();
		}

		// round was won with autobattle
		// winnerBit==1 round won, winnerBit==2 round lost
		if (data.responseData.state?.winnerBit > 0) {
			FH.HTML.MaximizeAfterBattle();
		}
	});

	FH.proxy.addHandler('BattlefieldService', 'submitMove', (data, postData) => {
		// round was won/lost by auto-complete battle during manual turn
		if (data.responseData['winnerBit'] > 0) {
			FH.HTML.MaximizeAfterBattle();
		}
	});

	// if battle was interrupted by browser refresh/server restart
	FH.proxy.addHandler('BattlefieldService', 'continueBattle', (data, postData) => {
		// round in progress was not auto-battle
		if (!data.responseData["isAutoBattle"]) {
			FH.HTML.MinimizeBeforeBattle();
		}
	});

	// if user surrenders
	FH.proxy.addHandler('BattlefieldService', 'surrender', (data, postData) => {
		if (data.responseData["surrenderBit"] == 1) {
			FH.HTML.MaximizeAfterBattle();
		}
	});

	// Nachbarn/Gildenmitglieder/Freunde Tab geöffnet
	FH.proxy.addHandler('OtherPlayerService', 'all', (data, postData) => {
		if (data.requestMethod === 'getNeighborList' || data.requestMethod === 'getFriendsList' || data.requestMethod === 'getClanMemberList' || data.requestMethod === 'getAwaitingFriendRequestCount') {
			Main.UpdatePlayerDict(data.responseData, 'PlayerList', data.requestMethod);
		}
		if (data.requestMethod === 'getSocialList') {
			if (data.responseData.neighbours) 
				Main.UpdatePlayerDict(data.responseData.neighbours, 'PlayerList', 'getNeighborList');
			if (data.responseData.guildMembers) 
				Main.UpdatePlayerDict(data.responseData.guildMembers, 'PlayerList', 'getClanMemberList');
			if (data.responseData.friends) 
				Main.UpdatePlayerDict(data.responseData.friends, 'PlayerList', 'getFriendsList');
		}
	});


	// --------------------------------------------------------------------------------------------------
	// goods translations
	FH.proxy.addHandler('ResourceService', 'getResourceDefinitions', (data, postData) => {
		FH.Goods.Data = Object.assign({}, ...data.responseData.map((x) => ({ [x.id]: x })));
	});


	// Required by the kits
	FH.proxy.addHandler('InventoryService', 'getItem', (data, postData) => {
		Main.UpdateInventoryItem(data.responseData);
	});


	// Required by the kits
	FH.proxy.addHandler('InventoryService', 'getItems', (data, postData) => {
		Main.UpdateInventory(data.responseData);
	});


	// Required by the kits
	FH.proxy.addHandler('InventoryService', 'getItemsByType', (data, postData) => {
		Main.UpdateInventory(data.responseData);
	});


	// Required by the kits
	FH.proxy.addHandler('InventoryService', 'getItemAmount', (data, postData) => {
		Main.UpdateInventoryAmount(data.responseData);
	});
	
	FH.proxy.addHandler('InventoryService', 'updateItem', (data, postData) => {
		Main.UpdateInventoryAmount2(data.responseData);
	});
	FH.proxy.addWsHandler('InventoryService', 'updateItem', data => {
		Main.UpdateInventoryAmount2(data.responseData);
	});



	// --------------------------------------------------------------------------------------------------
	// --------------------------------------------------------------------------------------------------
	// Es wurde das LG eines Mitspielers angeklickt, bzw davor die Übersicht

	// GB overview of another player
	FH.proxy.addHandler('GreatBuildingsService', 'getOtherPlayerOverview', (data, postData) => {
		Main.UpdatePlayerDict(data.responseData, 'LGOverview');

		// update investments
		if (Investment) {
			Investment.UpdateData(data.responseData, false);
		}

	});

	// es wird ein LG eines Spielers geöffnet

	// gbUpdateData sammelt die informationen aus mehreren Handlern
	let gbUpdateData = null;

	FH.proxy.addHandler('GreatBuildingsService', 'all', (data, postData) => {
		let getConstruction = data.requestMethod === 'getConstruction' ? data : null;
		let getConstructionRanking = data.requestMethod === 'getConstructionRanking' ? data : null;
		let contributeForgePoints = data.requestMethod === 'contributeForgePoints' ? data : null;
		let Rankings, Bonus = {}, Era;

		if (getConstruction != null) {
			Rankings = getConstruction.responseData.rankings;
			let EraName = getConstruction.responseData.ownerEra;
			if (EraName) Era = Technologies.Eras[EraName];
		}
		else if (getConstructionRanking != null) {
			Rankings = getConstructionRanking.responseData;
		}
		else if (contributeForgePoints != null) {
			Rankings = contributeForgePoints.responseData;
		}

		if (!Rankings) return 

		Main.CurrentGB.Rankings = Rankings;

		[entityId, playerId, level, contribution] = postData[0].requestData;
		let delay = 0;
		if (contribution && Rankings.map(x => (x.forge_points || 0)).reduce((a, b) => a + b, 0) == 0){
			delay = 50;
			level++;
			//contribution = 0;
		}
		
		setTimeout(()=>{
			Main.CurrentGB.Entity = FH.GBCalc.getGB(playerId, entityId);
	
			let Level = (level + !! contribution) || (Main.CurrentGB.Entity?.level || 0) + 1

			Main.CurrentGB.isPreviousLevel = Level <= Main.CurrentGB.Entity.level;
			Parts.IsPreviousLevel = Main.CurrentGB.isPreviousLevel;
			Main.CurrentGB.FromLevel = Level - 1;

			Main.CurrentGB.Tier = Parts.GetShownTier();
			
			if (!Main.CurrentGB.isPreviousLevel) 
				Parts.View = '';

			// GB was loaded
			$('#partCalc-Btn').removeClass('hud-btn-red');
			$('#partCalc-Btn-closed').remove();

			if ($('#OwnPartBox').length > 0) {
				Parts.CalcBody();
			}
		},delay)
	});

	FH.proxy.addHandler('GreatBuildingsService', 'getContributions', (data, postData) => {
		Main.UpdatePlayerDict(data.responseData, 'LGContributions');
	});

	// can be removed after game update 1.332
	FH.proxy.addHandler('CityMapService', 'updateEntity', (data, postData) => {
		let currentId = (Main.CurrentGB?.Entity?.player_id || "unknown")+ "_" + (Main.CurrentGB?.Entity?.id || "unknown");
		let dataId = data.responseData[0]?.player_id + "_" + data.responseData[0]?.id
		if (dataId == currentId && $('#OwnPartBox').length > 0) {
			Main.CurrentGB.Entity.max_level = data.responseData[0]?.max_level || Main.CurrentGB.Entity.max_level;
			Parts.CalcBody();
		}
	});

	FH.proxy.addHandler('OtherPlayerService', 'getOtherPlayerCityMapEntity', (data, postData) => {
		let currentId = (Main.CurrentGB?.Entity?.player_id || "unknown")+ "_" + (Main.CurrentGB?.Entity?.id || "unknown");
		let dataId = data.responseData[0]?.player_id + "_" + data.responseData[0]?.id
		if (dataId == currentId && $('#OwnPartBox').length > 0) {
			Main.CurrentGB.Entity.max_level = data.responseData[0]?.max_level || Main.CurrentGB.Entity.max_level;
			Parts.CalcBody();
		}
	});

	FH.proxy.addWsHandler('CityMapService', 'updateEntity', data => {
		for (let b of data.responseData) {
			Main.CityMapData[b.id]=b;
		}
		Main.CityMapUpdateEvent.trigger();
	});

	FH.proxy.addWsHandler('CityProductionService', 'pickupProduction', data => {
		for (let b of data.responseData.updatedEntities||[]) {
			Main.CityMapData[b.id]=b;
		}
		Main.CityMapUpdateEvent.trigger();
	});

	FH.proxy.addRequestHandler('InventoryService', 'useItem', (postData) => {
		if (postData?.requestData?.[0]?.__class__=="UseItemOnBuildingPayload") {
			if (Main.Inventory[postData?.requestData?.[0]?.itemId].itemAssetName =="store_building") {
				let id= postData?.requestData?.[0]?.mapEntityId
				if (Main.CityMapData[id]) delete Main.CityMapData[id]
				if (Main.CityBuildingsData[id]) delete Main.CityBuildingsData[id]
			}
		}
	});

	// player goods
	FH.proxy.addHandler('ResourceService', 'getPlayerResources', (data, postData) => {
		FH.RessourceStock = data.responseData.resources; // Keep this updated
		Outposts.CollectResources();
		FH.proxy.triggerCustomHandler('ResourcesUpdated')
		Castle.UpdateCastlePoints(data['requestId']);
	});
	FH.proxy.addHandler('ResourceService', 'getPlayerResourceBag', (data, postData) => {
		if (data.responseData?.type?.value && data.responseData?.type?.value != 'PlayerMain') return; // for now ignore all other source types
		FH.RessourceStock = data.responseData.resources.resources;
		Outposts.CollectResources();
		FH.proxy.triggerCustomHandler('ResourcesUpdated')
		Castle.UpdateCastlePoints(data['requestId']);
	});


	//--------------------------------------------------------------------------------------------------
	//--------------------------------------------------------------------------------------------------


	// Greatbuildings: LG Belohnungen von Arche in Events zählen
	FH.proxy.addHandler('OtherPlayerService', 'getEventsPaginated', (data, postData) => {
		if (data.responseData['events']) {
			GreatBuildings.HandleEventPage(data.responseData['events']);
		}
	});


	FH.proxy.addHandler('TimeService', 'updateTime', async (data, postData) => {
		GameTime.set(data.responseData.time);
		if (MainMenuLoaded) return;

	
		MainMenuLoaded = true;
		await FH.StartUpDone;	
		let MenuSetting = FH.Storage.getItem('SelectedMenu');
		Main.SelectedMenu = MenuSetting || 'RightBar';
		FH.menu.CallSelectedMenu(Main.SelectedMenu);
		
		Main.setLanguage();
		Main.setGameFilters();
		Quests.init();
	});


	// --------------------------------------------------------------------------------------------------
	FH.proxy.addRawWsHandler((data) => {
		let Msg = data?.[0];
		if (!Msg || !Msg.requestClass || !Msg.responseData) return;

		let requestClass = Msg.requestClass;
		let requestMethod = Msg.requestMethod;
		let responseData = Msg.responseData;

		// Goods Update after accepted Trade
		if (requestMethod === "newEvent" && responseData.type === "trade_accepted") {
			FH.RessourceStock[responseData.need.good_id] = (FH.RessourceStock[responseData.need.good_id] || 0) + responseData.need.value;
			FH.proxy.triggerCustomHandler("ResourcesUpdated");
		}
		// Inventory Update, e.g. when receiving FP packages from GB leveling	
		if (requestClass === 'InventoryService' && requestMethod === 'getItem') {
			Main.UpdateInventoryItem(responseData);
		}

		if (requestClass === 'InventoryService' && requestMethod === 'getItemAmount') {
			Main.UpdateInventoryAmount(responseData);

		}
	});

	// --------------------------------------------------------------------------------------------------
	// Quests
	FH.proxy.addHandler('QuestService', 'getUpdates', (data, PostData) => {
		if (PostData[0]?.requestClass === 'QuestService' && PostData[0]?.requestMethod === 'advanceQuest') {
			FPCollector.HandleAdvanceQuest(PostData[0]);
		}

		Main.Quests = data.responseData;

		FH.proxy.triggerCustomHandler('QuestsUpdated');
	});

	// Update unlocked features
	FH.proxy.addHandler('UnlockableFeatureService', 'getUnlockedFeatures', (data, postData) => {
		Main.UnlockedFeatures = data.responseData.map(function(obj) { return obj.feature; });
	});

	// Messages: Thread opened
	FH.proxy.addHandler('ConversationService', 'getConversation', (data, postData) => {
		if (data.responseData.adminIds?.length !== 0) { // prevent in private messages
			Main.OpenConversation = data.responseData;
			Calculator.ConversationContent = data.responseData.messages?.[0]?.text ?? null;
		}
		else { // forget the previously opened thread
			Main.OpenConversation = null;
			Calculator.ConversationContent = null;
			Calculator.ReadyToOpen = false;
		}
	});
	// Messages: New message in thread
	FH.proxy.addWsHandler('ConversationService', 'getNewMessage', (data, postData) => {
		if (Main.OpenConversation && Main.OpenConversation.id === data.responseData.conversationId)
			Calculator.ConversationContent = data.responseData.text;
	});
	// Messages: Thread closed
	FH.proxy.addHandler('ConversationService', 'markMessageRead', (data, postData) => {
		Main.OpenConversation = null;
		Calculator.ReadyToOpen = false;
	});

	FH.proxy.addHandler('ConversationService', 'sendMessage', (data, postData) => {
		if (data.responseData.sender.player_id !== FH.Player.ID) return;
		if (!Calculator.ConversationContent) return; // private message or empty thread

		Calculator.ConversationContentNew = data.responseData.text;
		Calculator.ConversationContentBeforeSend = Calculator.ConversationContent;
		Calculator.ReadyToOpen = true;
	});

})();

FH.Beta = {
	load: (active) => {
		if (active !== false) active = true;
		FH.Storage.setItem('BetaActive', active);
		location.reload();
	},
	menu: [
		'unitsGex',
		'marketOffers'
	],
	active: JSON.parse(FH.Storage.getItem('BetaActive')) || FH.BaseData.devMode === 'true'
};

FH.BgApiHandler = /** @type {null|((request: {type: string}&object) => Promise<{ok:true, data: any}|{ok:false, error:string}>)}*/ (null);

/**
 * Splits an { id: value, ... } map into an array of smaller maps, each kept under maxBytes (approximated via JSON.stringify length). 
 * Used so a single runtime.sendMessage call never risks exceeding the browser's message size limit (64MiB) when many entries need to be sent at once.
 * @param {Object<string, any>} entries
 * @param {number} [maxBytes]
 * @returns {Object<string, any>[]} an array of entry-object chunks
 */
function chunkEntriesBySize(entries, maxBytes = 8 * 1024 * 1024) {
	const chunks = [];
	let current = {};
	let currentSize = 0;

	for (const [id, value] of Object.entries(entries)) {
		// rough but cheap approximation of the serialized size of this entry
		const entrySize = JSON.stringify(value).length;

		if (currentSize + entrySize > maxBytes && Object.keys(current).length > 0) {
			chunks.push(current);
			current = {};
			currentSize = 0;
		}

		current[id] = value;
		currentSize += entrySize;
	}

	if (Object.keys(current).length > 0) chunks.push(current);
	return chunks;
}

let Main = {
	Language: 'en',
	SelectedMenu: 'RightBar',
	BonusService: null,
	EmissaryService: null,
	PlayerPortraits: [],
	Conversations: [],
	MetaIds: {},
	MetaUrls: {},
	CityEntities: null,
	StartUpType: null,
	OpenConversation: null,
	CurrentGB: {
		Entity: undefined,
		Rankings: undefined,
		isPreviousLevel: false,
		FromLevel: 0,
		Tier: 'copper'
	},

	// all buildings of the player
	CityMapData: {},
	CityBuildingsData: {},

	// Unlocked extensions
	Quests: null,
	ArkBonus: 0,
	Inventory: {},

	// all buildings additional data
	BuildingUpgrades: null,
	BuildingUpgradePaths: null,
	BuildingSets: null,
	BuildingChains: null,
	SelectionKits: null,
	
	BuildingFamilyLimits: null,
	CityMapUpdateEvent: {
		activateAfterTimeout: false,
		timeout: null,
		rebuildTimer: null,
		trigger:()=>{
			const f = ()=>{
				FH.proxy.triggerCustomHandler('CityMapUpdated');
				Main.CityMapUpdateEvent.rebuildWindows();
				CityMap.checkOutpostBuildings();
			}

			if (!Main.CityMapUpdateEvent.timeout) {
				f();
				Main.CityMapUpdateEvent.timeout = setTimeout(()=>{
					if (Main.CityMapUpdateEvent.activateAfterTimeout) f()
					Main.CityMapUpdateEvent.timeout = null;
					Main.CityMapUpdateEvent.activateAfterTimeout = false;
				}, 20);
			} else {
				Main.CityMapUpdateEvent.activateAfterTimeout = true;
			}
		},

		// A rebuild of these windows is slow in a big city, so a run of clicks gets one, shortly after the last click
		rebuildWindows: ()=>{
			clearTimeout(Main.CityMapUpdateEvent.rebuildTimer);
			Main.CityMapUpdateEvent.rebuildTimer = setTimeout(()=>{
				if ($('#bluegalaxy').length > 0) FH.BlueGalaxy.CalcBody();
				if ($('#Productions').length > 0) Productions.CalcBody();
			}, 1000);
		},
	},
	InventoryUpdateEvent: {
		activateAfterTimeout: false,
		timeout:null,
		trigger:()=>{
			const f = ()=>{
				FH.proxy.triggerCustomHandler('InventoryUpdated');
			}
			if (!Main.InventoryUpdateEvent.timeout) {
				f();
				Main.InventoryUpdateEvent.timeout = setTimeout(()=>{
					if (Main.InventoryUpdateEvent.activateAfterTimeout) f()
					Main.InventoryUpdateEvent.timeout = null;
					Main.InventoryUpdateEvent.activateAfterTimeout = false;
				}, 100);
			} else {
				Main.InventoryUpdateEvent.activateAfterTimeout = true;
			}
		}
	},

	/**
	* Version specific StartUp Code
	* Todo: Add code that should be executed only until the next update
	*
	*/
	VersionSpecificStartupCode: () => {
		let LastStartedVersion = FH.Storage.getItem('LastStartedVersion');
		let LastAgreedVersion = FH.Storage.getItem('LastAgreedVersion');

		if (!LastStartedVersion) {
			Main.StartUpType = 'DeletedSettings';
			/* Fresh install or deleted settings */
			/* Attention: If you do stuff here it might be executed every start when surfing in incognito mode */
		}
		else if (LastStartedVersion !== FH.BaseData.extVersion) {
			Main.StartUpType = 'UpdatedVersion';

			FH.HTML.ShowToastMsg({
				show: true,
				head: FH.t('Menu.NewVersion.Title'),
				text: FH.t('Menu.NewVersion.Desc') + ' <a class="clickable" onclick="Settings.BuildBox(1, 2)">ChangeLog</a>',
				type: 'success',
				allowToastClose: true,
				hideAfter: 30000,
			});
			/* We have a new version installed and started the first time */
		}
		else if (LastAgreedVersion !== FH.BaseData.extVersion) {
			Main.StartUpType = 'NotAgreed';
			/* This is a second start, but the player has not yet agreed to the new prompt */
		}
		else {
			Main.StartUpType = 'RegularStart';
			/* Normal start */
		}

		FH.Storage.setItem('LastStartedVersion', FH.BaseData.extVersion);
		FH.Storage.setItem('LastAgreedVersion', FH.BaseData.extVersion); //Comment out this line if you have something the player must agree on
	},


	/**
	 * Fetches and applies city entity metadata from the database and CDN.
	 * Performs fetch operations in content script context to avoid MV3 service-worker timeout issues.
	 *
	 * @param {Object} buildingUrls - A mapping where keys represent building IDs and values contain {url, hash}.
	 * @param {string} [region] - The region code for the current world, e.g. "de".
	 */
	CityEntityBuilder: async (buildingUrls) => {
		await IndexDB.getDB();
		let buildingsOld = await IndexDB.db.buildingMeta.toArray();
		buildingsOld = Object.assign({}, ...buildingsOld.map(x => ({ [x.id]: x })));

		const region = String(FH.World).replace(/\d+$/, '') || 'unknown';

		let Metadata = {};   // parsed metadata, used in the game
		const rawMeta = {};  // { hash, json } per id, to fill the extension DB for the planner
		const failed = [];   // ids that could not be loaded
		const fetchedIds = []; // ids downloaded from the CDN in this run

		const urlIds = Object.keys(buildingUrls);
		const maxConcurrent = 10; // z.B. 10 gleichzeitige Requests
		let active = 0;
		let index = 0;

		function accept(id, hash, json) {
			if (typeof json !== 'string' || json === '') return false;

			let parsed;
			try {
				parsed = JSON.parse(json);
			} catch (e) {
				return false;
			}
			if (!parsed || typeof parsed !== 'object') return false;

			Metadata[id] = parsed;
			rawMeta[id] = { hash: hash || null, json: json };
			return true;
		}

		const toFetch = [];
		for (const id of urlIds) {
			const urlInfo = buildingUrls[id];
			const cached = buildingsOld[id];

			// Unreadable cache entries are re-downloaded
			if (!cached || cached.hash !== urlInfo.hash || !accept(id, cached.hash, cached.json)) {
				toFetch.push(id);
			}
		}
		buildingsOld = null; // not needed anymore, don't keep it alive during the downloads

		const missingCount = toFetch.length;
		const showWarning = missingCount > 100;

		console.debug(`Forge Hammer [meta]: ${missingCount} building(s) missing or stale -> ${missingCount === 0 ? 'nothing to fetch' : 'fetching from CDN'}`);

		// Show loading indicator if needed
		let warningDiv = null;
		if (showWarning) {
			warningDiv = document.createElement('div');
			warningDiv.innerHTML = `<div><div id="DBCreationWarning" style="position:fixed;bottom:0;right:0;min-width:300px;max-width:450px;width:50%;height:max-content;padding:0 1rem 1rem 0;background-color:#000000cc;color:#eee;z-index:9999999999;display:flex;align-items:center;justify-content:center;font-size:0.95rem;text-align:center;flex-direction:column;box-shadow:0 0 50px 50px #000c">
				<div style="width:100%;text-align:right;padding-bottom:0.5rem;"><span style="cursor:pointer" onclick="document.getElementById('DBCreationWarning').remove()">${FH.t("DBCreationWarning.CloseOverlay")} <b>&#10799;</b></span></div>
				<h2>Forge Hammer: ${FH.t("DBCreationWarning.Title")}</h2> </br>
				${FH.t("DBCreationWarning.ExplanationLine1")}<br> 
				${FH.t("DBCreationWarning.ExplanationLine2")}</br></br>
				<div style="position:relative;height:75px;"><div class="loading-data" style="height:0;background:unset;top:30px;"><span class="loadericon" style="zoom:0.5"></span></div></div>
			</div>`;
			document.body.appendChild(warningDiv);
		}

		function fetchMeta(id, meta, retries = 3) {
			return new Promise(resolve => {
				const xhr = new XMLHttpRequest();
				xhr.open("GET", meta.url, true);

				let settled = false;
				const finish = () => {
					if (settled) return true;
					settled = true;
					return false;
				};

				let timeout = setTimeout(() => {
					xhr.abort();
				}, 10000); // 10 Sekunden Timeout

				const retry = () => {
					if (finish()) return;
					if (retries > 0) {
						setTimeout(() => fetchMeta(id, meta, retries - 1).then(resolve), 1000);
					} else {
						failed.push(id);
						resolve();
					}
				};

				xhr.onreadystatechange = function () {
					if (xhr.readyState !== XMLHttpRequest.DONE) return;
					clearTimeout(timeout);

					if (xhr.status === 200) {
						if (accept(id, meta.hash, xhr.responseText)) {
							if (finish()) return;
							fetchedIds.push(id);
							// only cache what parsed, so the cache cannot go stale-and-broken
							Promise.resolve(IndexDB.db.buildingMeta.put({ id: id, hash: meta.hash, json: xhr.responseText }))
								.catch(e => console.warn('Forge Hammer [meta]: could not cache', id, e));
							resolve();
						} else {
							console.warn('Forge Hammer [meta]: unreadable response for', id, meta.url);
							retry();
						}
						return;
					}

					if (retries === 0) console.warn('Failed to load', meta.url, xhr.status);
					retry();
				};

				xhr.onerror = () => {
					clearTimeout(timeout);
					retry();
				};

				xhr.send();
			});
		}

		async function runNext() {
			while (active < maxConcurrent && index < toFetch.length) {
				const id = toFetch[index++];
				const meta = buildingUrls[id];
				
				active++;
				fetchMeta(id, meta).then(() => {
					active--;
					runNext();
				});
			}
		}

		await new Promise(resolve => {
			function checkDone() {
				if (index >= toFetch.length && active === 0) resolve();
				else setTimeout(checkDone, 100);
			}
			runNext();
			checkDone();
		});
		if (warningDiv) warningDiv.remove();
		Main.CityEntities = Metadata;
		Main.correctBuildingType();
		Main.Inactives.check();
		Kits.CreateUpgradeSchemes();
		if (failed.length) {
			console.warn(`Forge Hammer [meta]: ${failed.length} building(s) could not be downloaded`, failed);
		}

		async function sendBatch(ids) {
			if (!ids.length) return [];

			const entries = {};
			for (const id of ids) entries[id] = rawMeta[id];

			let response;
			try {
				response = await Main.sendExtMessage({
					type: 'buildingMetaSet',
					region: region,
					entries: entries,
					timeout: 15000,
				});
			} catch (error) {
				console.warn('Forge Hammer [meta]: failed to persist a batch', error);
				response = undefined;
			}

			if (response) {
				return Array.isArray(response.skippedIds) ? response.skippedIds : [];
			}

			// Halve the batch so one bad or oversized entry cannot take the other 399 with it
			if (ids.length === 1) {
				console.warn('Forge Hammer [meta]: could not persist', ids[0]);
				return ids.slice();
			}

			const mid = Math.ceil(ids.length / 2);
			const left = await sendBatch(ids.slice(0, mid));
			const right = await sendBatch(ids.slice(mid));
			return left.concat(right);
		}

		async function sendAll(ids) {
			const chunkSize = 400;
			let unsent = [];
			for (let i = 0; i < ids.length; i += chunkSize) {
				unsent = unsent.concat(await sendBatch(ids.slice(i, i + chunkSize)));
			}
			return unsent;
		}

		/**
		 * @returns {Promise<Object<string, string>|null>} id => hash of the entries the background DB holds for this region, null if unknown
		 */
		async function getStoredHashes() {
			try {
				const stored = await Main.sendExtMessage({
					type: 'buildingMetaIds',
					region: region,
					withHash: true,
					timeout: 15000,
				});
				return (stored && typeof stored === 'object' && !Array.isArray(stored)) ? stored : null;
			} catch (error) {
				return null;
			}
		}

		/**
		 * Sends only entries the background DB is missing or holds with another hash.
		 * Previously every cached entry was sent on each page load.
		 */
		async function updateBackgroundDB() {
			const stored = await getStoredHashes();

			// background not reachable/answering: at least send what was downloaded in this run
			const ids = stored
				? Object.keys(rawMeta).filter(id => stored[id] !== rawMeta[id].hash)
				: fetchedIds.filter(id => rawMeta[id]);

			if (!ids.length) {
				console.debug(`Forge Hammer [meta]: planner DB for region "${region}" is up to date`);
				return;
			}

			let unsent = await sendAll(ids);

			// verify once and resend what did not arrive
			const check = await getStoredHashes();
			if (check) {
				const missing = ids.filter(id => check[id] !== rawMeta[id].hash);

				if (missing.length) {
					console.warn(`Forge Hammer [meta]: ${missing.length} entr(ies) missing after sync, resending`);
					unsent = await sendAll(missing);
				} else {
					unsent = [];
				}
			}

			if (unsent.length) {
				console.error(`Forge Hammer [meta]: ${unsent.length} building(s) could not be stored for the planner`, unsent);
			} else {
				console.debug(`Forge Hammer [meta]: ${ids.length} building(s) updated in the planner DB for region "${region}"`);
			}
		}

		await updateBackgroundDB();
	},


	/**
	 * Updates the `type` property of each CityEntity in `Main.CityEntities` if it is missing.
	 */
	correctBuildingType: () => {
		for (let i in Main.CityEntities) {
			if (!Main.CityEntities.hasOwnProperty(i)) continue;

			let CityEntity = Main.CityEntities[i];
			if (!CityEntity.type) CityEntity.type = CityEntity?.components?.AllAge?.tags?.tags?.find(value => value.hasOwnProperty('buildingType')).buildingType;
        }
	},


	/**
	 * Etwas zur background.js schicken
	 *
	 * @param {any & {type: string}} data
	 */
	sendExtMessage: async (data) => {
		/** @type {null|Promise<{ok:true,data:any}|{ok:false,error:string}|unknown>} */
		let _responsePromise = null;

		if (typeof chrome !== 'undefined') {
			_responsePromise = new Promise((resolve, reject) => {
				try {
					chrome.runtime.sendMessage(FH.BaseData.extID, data, (response) => {
						if (chrome.runtime.lastError) {
							// e.g. "Could not establish connection. Receiving end does not exist."
							reject(new Error(chrome.runtime.lastError.message));
							return;
						}
						resolve(response);
					});
				} catch (error) {
					// e.g. "Message exceeded maximum allowed size of 64MiB."
					reject(error);
				}
			});
		}
		else if (FH.BgApiHandler != null) {
			_responsePromise = FH.BgApiHandler(data);

		}
		else {
			throw new Error('No implementation for Extension communication found');
		}

		const responsePromise = _responsePromise;

		// clear timer as soon as the response arrives
		const timeoutMs = Number.isInteger(data.timeout) ? data.timeout : 1000;
		let timer = null;

		const response = await new Promise((resolve, reject) => {
			timer = setTimeout(() => resolve({ ok: false, error: "response timeout for: " + JSON.stringify({ type: data.type, action: data.action }) }), timeoutMs);
			responsePromise.then(resolve, reject);
		}).finally(() => clearTimeout(timer));

		if (typeof response !== 'object' || typeof response.ok !== 'boolean') {
			throw new Error('invalid response from Extension-API call');
		}

		if (response.ok === true) {
			return response.data;
		}
		else {
			if (response.error.indexOf('"type":"alerts"')=== -1 && response.error.indexOf('"action":"getAll"') === -1)
				console.warn('EXT-API error: ' + response.error);
		}
	},


	setLanguage: () => {
		Main.Language = FH.BaseData.GuiLng;
	},


	setGameFilters: () => {
		let filters = JSON.parse(FH.Storage.getItem('GameColorFilters'));
		if (!filters) return;

		// only set non-standard filters
		let active = [];
		if (filters.brightness !== 1) active.push(`brightness(${filters.brightness})`);
		if (filters.contrast !== 1) active.push(`contrast(${filters.contrast})`);
		if (filters.saturation !== 1) active.push(`saturate(${filters.saturation})`);
		if (filters.hue % 360 !== 0) active.push(`hue-rotate(${filters.hue}deg)`);

		if (active.length === 0) FH.Storage.removeItem('GameColorFilters');
		$('#game-container').css('filter', active.join(' ') || 'none');
	},


	/**
	 * Add x minutes or x hours to the current time
	 *
	 * @param hrs
	 * @param min
	 * @returns {number}
	 */
	getAddedDateTime: (hrs, min = 0) => {
		let time = Main.getCurrentDateTime(),
			h = hrs || 0,
			m = min || 0,

			// Zeit aufschlagen
			newTime = time + (1000 * 60 * m) + (1000 * 60 * 60 * h),

			// daraus neues Datumsobjekt erzeugen
			newDate = new Date(newTime);

		return newDate.getTime();
	},


	/**
	 * @returns {number}
	 */
	getCurrentDateTime: () => {
		return Main.getCurrentDate().getTime();
	},


	/**
	 * @returns {Date}
	 */
	getCurrentDate: () => {
		return new Date(Date.now() + GameTime.Offset*1000);
	},


	round: (value) => {
		let Epsilon = 0.000001;

		if (value >= 0) {
			return Math.round(value + Epsilon);
		}
		else {
			return Math.round(value - Epsilon);
		}
	},


	/**
	 * Storage has always had a time surcharge
	 *
	 * @param {number} actual
	 * @param {number} storage
	 * @returns {string|boolean}
	 */
	compareTime: (actual, storage) => {
		if (storage === null) {
			return true;
		} else if (actual > storage) {
			return true;

			// Zeit Differenz berechnen
		} else if (storage > actual) {

			let diff = Math.abs(actual - storage),
				timeDiff = new Date(diff);

			let hh = Math.floor(timeDiff / 1000 / 60 / 60);
			if (hh < 10) {
				hh = '0' + hh;
			}
			timeDiff -= hh * 1000 * 60 * 60;

			let mm = Math.floor(timeDiff / 1000 / 60);
			if (mm < 10) {
				mm = '0' + mm;
			}
			timeDiff -= mm * 1000 * 60;

			let ss = Math.floor(timeDiff / 1000);
			if (ss < 10) {
				ss = '0' + ss;
			}

			return mm + "min und " + ss + 's';
		}
	},


	/**
	 * Check whether an update is necessary
	 */
	checkNextUpdate: (ep) => {
		let s = FH.Storage.getItem(ep),
			a = Main.getCurrentDateTime();

		return Main.compareTime(a, s);
	},


	/**
	 * @param {string} PlayerID - The unique identifier for the player.
	 * @param {string} PlayerName - The display name of the player.
	 * @returns {string} A hyperlink to the player's profile if links are enabled in settings,
	 * or the player's name as plain text otherwise.
	 */
	GetPlayerLink: (PlayerID, PlayerName) => {
		if (Settings.GetSetting('ShowLinks')) {
			let PlayerLink = FH.helper.str.Replacer(FH.Links.Player.scoredb, { 'world': FH.World.toUpperCase(), 'playerid': PlayerID });
			if (FH.Storage.getItem('linkSite') === 'siteForgedb')
				PlayerLink = FH.helper.str.Replacer(FH.Links.Player.foestats, { 'server': FH.World.toLowerCase().replace(/[0-9]/g, ''), 'world': FH.World.toLowerCase(), 'playerid': PlayerID });

			return `<a class="external-link game-cursor" href="${PlayerLink}" target="_blank">${FH.HTML.escapeHtml(PlayerName)} ${FH.Links.Icon}</a>`;
		}
		else {
			return FH.HTML.escapeHtml(PlayerName);
		}
	},


	/**
	 * @param {string} PlayerID - The unique identifier for the player
	 * @returns {string} A URL to the player's profile if links are enabled in settings or #
	 */
	GetPlayerLinkURL: (PlayerID) => {
		if (Settings.GetSetting('ShowLinks')) {
			let PlayerLink = FH.helper.str.Replacer(FH.Links.Player.scoredb, { 'world': FH.World.toUpperCase(), 'playerid': PlayerID });
			if (FH.Storage.getItem('linkSite') === 'siteForgedb')
				PlayerLink = FH.helper.str.Replacer(FH.Links.Player.foestats, { 'server': FH.World.toLowerCase().replace(/[0-9]/g, ''), 'world': FH.World.toLowerCase(), 'playerid': PlayerID });

			return PlayerLink;
		}
		return '#';
	},


	/**
	 * @param {string} GuildID - The unique identifier for the guild.
	 * @param {string} GuildName - The name of the guild.
	 * @param {string} [WorldId] - The world identifier. Defaults to `FH.World` when not provided.
	 * @returns {string} - A hyperlink to the guild or the plain text of the guild name, depending on the settings.
	 */
	GetGuildLink: (GuildID, GuildName, WorldId=FH.World) => {
		if (Settings.GetSetting('ShowLinks')) {
			let GuildLink = FH.helper.str.Replacer(FH.Links.Guild.scoredb, { 'world': WorldId.toUpperCase(), 'guildid': GuildID });
			if (FH.Storage.getItem('linkSite') === 'siteForgedb')
				GuildLink = FH.helper.str.Replacer(FH.Links.Guild.foestats, { 'server': WorldId.toLowerCase().replace(/[0-9]/g, ''), 'world': WorldId.toLowerCase(), 'guildid': GuildID });

			return `<a class="external-link game-cursor" href="${GuildLink}" target="_blank">${FH.HTML.escapeHtml(GuildName)} ${FH.Links.Icon}</a>`;
		}
		else {
			return FH.HTML.escapeHtml(GuildName);
		}
	},


	/**
	 * @param {string} BuildingID - The unique identifier for the building.
	 * @param {string} BuildingName - The name of the building to be displayed.
	 * @returns {string} A string containing either an FH.HTML.link or plain text for the building name.
	 */
	GetBuildingLink: (BuildingID, BuildingName) => {
		if (Settings.GetSetting('ShowLinks')) {
			let BuildingLink = FH.helper.str.Replacer(FH.Links.Building, {'buildingid': BuildingID });

			return `<a class="external-link game-cursor" href="${BuildingLink}" target="_blank">${BuildingName} ${FH.Links.Icon}</a>`;
		}
		else {
			return BuildingName;
		}
	},


	/**
	 * Adds a value to a FormData object under the specified prefix/key, serialising objects/arrays.
	 *
	 * @param {FormData} formData the formdata to add this data to
	 * @param {string} prefix the prefix/key for the value to store
	 * @param {any} value the value to store
	 */
	obj2FormData: (() => {// closure
		// Funktion wird im scope definiert, damit die rekursion direkt darauf zugreifen kann.
		function obj2FormData(formData, prefix, value) {
			if (typeof value === 'object') {
				for (let k in value) {
					if (!value.hasOwnProperty(k)) continue;
					obj2FormData(formData, `${prefix}[${k}]`, value[k]);
				}
			} else {
				formData.append(prefix, '' + value);
			}
		}
		return obj2FormData;
	})(),

	
	/**
	 * Sending data "home"
	 *
	 * @param data
	 * @param ep
	 * @param successCallback
	 */
	send2Server: (data, ep, successCallback) => {

		let req = fetch(
			ApiURL + ep + '/?player_id=' + FH.Player.ID + '&guild_id=' + FH.Guild.ID + '&world=' + FH.World,
			{
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({ data })
			}
		);

		if (successCallback !== undefined) {
			req
				.then(response => {
					if (response.status === 200) {
						response
							.json()
							.then(successCallback)
							;
					}
				});
		}
	},

	/**
	 * Back up player data
	 *
	 * @param d
	 */
	StartUp: async (d) => {
		//console.log("StartUp called");
		Settings.Init(false);

		Main.VersionSpecificStartupCode();
		FH.Guild.ID = d['clan_id'];
		FH.Guild.Permission = d['clan_permissions'];
		//FH.World = window.location.hostname.split('.')[0];
		FH.CurrentEra = d['era'];
		if (FH.CurrentEra['era']) FH.CurrentEra = FH.CurrentEra['era'];
		FH.CurrentEraID = Technologies.Eras[FH.CurrentEra];

		Main.sendExtMessage({
			type: 'storeData',
			key: 'current_guild_id',
			data: FH.Guild.ID
		});
		FH.Storage.setItem('current_guild_id', FH.Guild.ID);

		FH.Player.ID = d['player_id'];
		Main.sendExtMessage({
			type: 'storeData',
			key: 'current_player_id',
			data: FH.Player.ID
		});
		FH.Storage.setItem('current_player_id', FH.Player.ID);

		IndexDB.Init(FH.Player.ID);

		Main.sendExtMessage({
			type: 'storeData',
			key: 'current_world',
			data: FH.World
		});
		FH.Storage.setItem('current_world', FH.World);

		FH.Player.Name = d['user_name'];
		Main.sendExtMessage({
			type: 'storeData',
			key: 'current_player_name',
			data: FH.Player.Name
		});

		FH.Player.Avatar = d.portrait_id;
		await ExistenceConfirmed('Main.CityEntities||srcLinks.FileList||Infoboard||EventHandler||TranslationData');
	
		Infoboard.Init();
		EventHandler.Init();
		
		window.dispatchEvent(new CustomEvent('forgehammer#StartUpDone'))
		
		// remove campagnemap storage - can be removed again at some point
		FH.Storage.removeItem('AllProvinces');
	},


	Allies: {
		buildingList:null,
		allyList:null,
		meta:null,
		rarities:null,
		names:null,
		buildingBoostSums:[],
		rarityOrder: [],
		plan: {},
		rarityPlan: {},
		planRows: {},
		selected: new Set(),
		boostList: [
			{feature:"all",type: "att_boost_attacker"},
			{feature:"all",type: "att_boost_defender"},
			{feature:"battleground",type: "att_boost_attacker"},
			{feature:"battleground",type: "att_boost_defender"},
			{feature:"guild_expedition",type: "att_boost_attacker"},
			{feature:"guild_expedition",type: "att_boost_defender"},
			{feature:"all",type: "def_boost_attacker"},
			{feature:"all",type: "def_boost_defender"},
			{feature:"battleground",type: "def_boost_attacker"},
			{feature:"battleground",type: "def_boost_defender"},
			{feature:"guild_expedition",type: "def_boost_attacker"},
			{feature:"guild_expedition",type: "def_boost_defender"},
		],
		HideFragments: FH.Storage.getItem('AllyListHideFragments') !== 'false',
		HideUnassigned: FH.Storage.getItem('AllyListHideUnassigned') !== 'false',
		HideEmptyRooms: FH.Storage.getItem('AllyListHideEmptyRooms') !== 'false',
		rarityFilter: [],
		nameFilter: '',

		getAllies:(allies)=>{
			Main.Allies.allyList = Object.assign({}, ...allies.map(a=>({[a.id]:a})));
			let list = Main.Allies.buildingList = {}
			for (let ally of allies) {
				if (!ally.mapEntityId) continue
				if (list[ally.mapEntityId]) 
					list[ally.mapEntityId][ally.id]=ally.id
				else 
				 	list[ally.mapEntityId] = {[ally.id]:ally.id}
			}
			Main.Allies.updateAllyList()
		},

		updateAlly:(ally)=>{
			if (ally.mapEntityId) {
				let list = Main.Allies.buildingList
				if (list[ally.mapEntityId]) 
					list[ally.mapEntityId][ally.id]=ally.id
				else 
				 	list[ally.mapEntityId] = {[ally.id]:ally.id}
			} else {
				let mapID = Main.Allies.allyList[ally.id]?.mapEntityId
				if (mapID) {
					delete Main.Allies.buildingList[mapID][ally.id]
					if (Object.keys(Main.Allies.buildingList[mapID]).length==0) delete Main.Allies.buildingList[mapID]
				}
			}
			Main.Allies.allyList[ally.id] = ally
			Main.Allies.updateAllyList()
		},

		addAlly:(ally)=>{
			Main.Allies.allyList[ally.id]=ally
			Main.Allies.updateAllyList()
		},

		setMeta:(raw)=>{
			let meta = Main.Allies.meta = {} 
			for (let ally of raw) {
				meta[ally.id]=ally
			}
		},

		getProd:(CityMapId) => {
			let M = Main.Allies;
			if (!M.buildingList?.[CityMapId]) return null;
			let prod={}
			Object.values(M.buildingList[CityMapId]).forEach(id=> {
				let a=M.allyList[id];
				a.currentLevel.boosts = Main.Allies.getAllyBoosts(a.allyId,a.level,a.rarity.value);
				if (a.currentLevel?.boosts) prod.boosts = (prod.boosts||[]).concat(a.currentLevel.boosts);
			})
			return prod
		},

		tooltip:(id)=>{
			if (!Main.Allies.buildingList?.[id]) return ""
			return `data-allies ="${JSON.stringify(Object.values(Main.Allies.buildingList[id]))}"`
		},

		setRarities:(raw)=>{
			Main.Allies.rarities=Object.assign({}, ...raw.map(r=>({[r.id.value]:r})))
			Main.Allies.rarityOrder = Object.keys(Main.Allies.rarities);
		},

		setTypes:(raw)=>{
			Main.Allies.types=Object.assign({}, ...raw.map(t=>({[t.id]:t})))
		},

		getAllieData:(id)=>{
			let ally = structuredClone(Main.Allies.allyList[id]);
			ally.rarity=ally.rarity.value;
			ally.name=Main.Allies.meta[ally.allyId]?.name;
			ally.typeName=Main.Allies.types[ally.type]?.name;
			ally.type=Main.Allies.meta[ally.allyId]?.allyType;
			ally.currentLevel.boosts = Main.Allies.getAllyBoosts(ally.allyId,ally.level,ally.rarity)

			return ally
		},

		// id = stringed ally identifier
		getAllyBoosts:(id,level,rarity)=>{
			let r=0;
			let boosts = [];
			do {
				boosts = boosts.concat((Main.Allies.meta[id]?.rarityInfo[r]?.rarityBoosts || []).map(x=>x.boost[level]));
				r++;
			} while (Main.Allies.meta[id]?.rarityInfo[r-1]?.rarity.value != rarity && r<Main.Allies.meta[id]?.rarityInfo.length)
			return boosts;
		},

		showAllyList:(closeIfOpen = false)=>{

			if ($('#AllyList').length === 0) {
				FH.HTML.Box({
					id: 'AllyList',
					title: FH.t('Boxes.AllyList.Title'),
					auto_close: true,
					dragdrop: true,
					minimize: true,
					resize: true,
					settings: Main.Allies.ShowSettings,
					popout: true,
					active_maps:"main",				
				});
				AllySkills.BuildTabs();
				FH.HTML.on('AllyList', 'change', '#AllyListOverview .ally-popup input[type=checkbox]', () => {
					Main.Allies.rarityFilter = $('#AllyListOverview .ally-popup input[type=checkbox]:checked').get().map(input => input.value);
					Main.Allies.applyFilter();
				});
				FH.HTML.on('AllyList', 'input', '#AllyListOverview .ally-popup input[type=search]', function () {
					Main.Allies.nameFilter = $(this).val();
					Main.Allies.applyFilter();
				});
			} else {
				if (closeIfOpen) {
					FH.HTML.CloseOpenBox('AllyList');
					return;
				}
			}
			Main.Allies.updateAllyList()
		},


		setFilter:(filter, value)=>{
			Main.Allies[filter] = value;
			FH.Storage.setItem('AllyList' + filter, value ? 'true' : 'false');
			Main.Allies.updateAllyList();
		},

		// Hides the rows instead of building them again, so that the filter popup stays open
		applyFilter:()=>{
			let rarities = Main.Allies.rarityFilter,
				searched = AllySkills.SearchTerms(Main.Allies.nameFilter);
			$('#AllyListOverview .ally-popup-btn[data-column=rarity]').toggleClass('btn-active', rarities.length > 0);
			$('#AllyListOverview .ally-popup-btn[data-column=name]').toggleClass('btn-active', searched.length > 0);
			$('#AllyListOverview .allyRoomRow').each((i, e) => $(e).toggle(
				(!rarities.length || rarities.includes(e.dataset.rarity)) &&
				(!searched.length || searched.some(name => e.dataset.name.includes(name)))
			));
			Main.Allies.updatePlan();
			Main.Allies.updateSelection();
		},

         portrait: (allyId) => {
             if (!allyId) return '';

             return `<img
                 class="ally-portrait helperTT"
                 data-ally="${allyId}"
                 data-callback_tt="portraitTT"
                 src="${srcLinks.get(`/historical_allies/portraits/historical_allies_portrait_ally_${allyId}.png`, true)}"
                 alt=""
              >`;
        },

          portraitTT: (e) => {
              let allyId = e?.currentTarget?.dataset?.ally;
                if (!allyId) return '';

              let name = Main.Allies.meta?.[allyId]?.name;	  

              return `<div class="ally-portrait-tt">
                  ${name ? `<h2>${name}</h2>` : ''}
                  <img src="${srcLinks.get(`/historical_allies/allies_large/historical_allies_big_${allyId}.png`, true)}" alt="">
            </div>`;
        },

		updateAllyList:()=>{
			Main.Allies.buildingBoostSums=[]
			if ($('#AllyList').length === 0) return;
			let buildings = Object.assign({},...Object.values(Main.CityMapData).map(x=>({id:x.id,metaID:x.cityentity_id,rooms:structuredClone(Main.CityEntities[x.cityentity_id]?.components?.AllAge?.ally?.rooms)})).filter(x=>x.rooms!==undefined).map(x=>({[x.id]:x})))
			let rooms = {}
			let unassigned = 0;
			Object.values(Main.Allies.allyList).forEach(x=>{
				if (x.mapEntityId) {
					let rs=buildings[x.mapEntityId].rooms
					for (let r of rs) {
						if (!r.ally && r.rarity?.value == x.rarity.value) {
							r.ally = x
							return
						}
					}
					for (let r of rs) {
						if (!r.ally && !r.rarity) {
							r.ally = x
						}
					}
				} else {
					rooms[0+"#" + unassigned] = {
						planKey: String(x.id),
						allyId: x.allyId || "",
						allyRarity: x.rarity?.value || "",
						allyLevel: x.level || null,												
						allyBoosts: Main.Allies.getAllyBoosts(x.allyId, x.level, x.rarity.value||"") || null,
						allyName: Main.Allies.meta[x.allyId]?.name || "",
					}
					unassigned++
				}
			})
			Object.values(buildings).forEach(b=>{
				for (let [i,r] of Object.entries(b.rooms)) {
					rooms[b.id+"#" + i] = {
						buildingName: Main.CityEntities[b.metaID].name,
						buildingMeta:b.metaID,
						roomRarity: r.rarity?.value || Object.keys(Main.Allies.rarities).join("#"),
						planKey: r.ally ? String(r.ally.id) : null,
						allyRarity: r.ally?.rarity?.value || "",
						allyId: r.ally?.allyId || "",
						allyLevel: r.ally?.level || null,												
						allyBoosts: Main.Allies.getAllyBoosts(r.ally?.allyId, r.ally?.level, r.ally?.rarity?.value||"") || null,
						allyName: Main.Allies.meta[r.ally?.allyId]?.name || "",
					}
				}
			})
			Object.values(Main.Inventory).filter(x=>x?.item?.reward?.assembledReward?.type=="ally").forEach(x=>{
				if (!x.inStock) return;
				rooms[0+"#" + unassigned] = {
					planKey: 'f' + x.id,
					fragmentsAmount: x.inStock,
					fragmentsNeeded: x.item.reward.requiredAmount,
					allyRarity: x.item.reward.assembledReward.rarity?.value || "",
					allyId: x.item.reward.assembledReward.subType || "",
					allyLevel: x.item.reward.assembledReward.level || null,												
					allyBoosts: Main.Allies.getAllyBoosts(x.item.reward.assembledReward.subType, x.item.reward.assembledReward.level, x.item.reward.assembledReward.rarity?.value||"") || null,
					allyName: x.item.reward.assembledReward.name,
				}
				unassigned++
			})

			let html=`<div class="ally-overview-bar sticky dark-bg p5">`
				for (let [filter, label] of [['HideFragments', 'FilterFragments'], ['HideUnassigned', 'FilterUnassigned'], ['HideEmptyRooms', 'FilterEmptyRooms']]) {
					html+=`<label class="clickable" style="margin-right:8px"><input type="checkbox" ${Main.Allies[filter] ? 'checked' : ''} onchange="FH.Main.Allies.setFilter('${filter}', this.checked)"> ${FH.t('Boxes.AllyList.' + label)}</label>`
				}
			html+=`<span class="ally-plan-bar">
					<label class="game-cursor"><span id="AllyPlanAllLabel">${FH.t('Boxes.Stats.BtnAll')}</span>: <input type="number" id="AllyPlanAll" min="1" max="100"></label>
					<button id="AllyPlanReset" class="btn btn-slim">${FH.t('General.Reset')}</button>
				</span>
				<div id="AllyPlanTotal" class="flex itemscenter gap5"></div>
				</div>`
			html+=`<table id="AllyListTable" class="foe-table">`
			html+=`<thead class="sticky"><tr class="sorter-header sort2">
							<th class="no-sort"><input type="checkbox" id="AllySelectAll" class="game-cursor"></th>
							<th class="no-sort"></th>
							<th class="no-sort">${FH.t('Boxes.AllyList.Ally')} ${AllySkills.NamePopup(Main.Allies.nameFilter)}</th>
							<th class="is-number" data-type="ally-list">${FH.t('Boxes.AllySkills.Rarity')} ${AllySkills.RarityPopup(Main.Allies.rarityFilter)}</th>
							<th class="is-number" data-type="ally-list">${FH.t('Boxes.AllyList.Level')}</th>`;
							for (const b of Main.Allies.boostList) {
								html+= `<th class="is-number" data-type="ally-list"><span class="resicon ${b.type}-${b.feature}"></span></th>`
							}
					html+=`</tr>
				</thead>
				<tbody class="ally-list">`;

			const sortRank = (r) => Main.Allies.rarityOrder.indexOf(r.allyRarity) + (r.buildingName?10:0) + (r.fragmentsAmount?100:0);
			let sortedRooms = Object.entries(rooms).sort((a,b) => sortRank(a[1]) - sortRank(b[1]));

			// Drops the plans that are reached and the plans and ticks whose copy is gone; hidden fragments keep theirs
			let plan = {}, rarityPlan = {}, selected = new Set();
			for (let r of Object.values(rooms)) {
				if (Main.Allies.plan[r.planKey] > r.allyLevel) plan[r.planKey] = Main.Allies.plan[r.planKey];
				let rarity = Main.Allies.rarityPlan[r.planKey];
				if (rarity && Main.Allies.rarityIndex(r.allyId, rarity) > Main.Allies.rarityIndex(r.allyId, r.allyRarity)) rarityPlan[r.planKey] = rarity;
				if (Main.Allies.selected.has(r.planKey)) selected.add(r.planKey);
			}
			Main.Allies.plan = plan;
			Main.Allies.rarityPlan = rarityPlan;
			Main.Allies.selected = selected;
			Main.Allies.planRows = {};

			for (let [roomId,r] of sortedRooms) {
				let buildingId=roomId.split("#")[0]
				if (Main.Allies.HideFragments && r.fragmentsAmount) continue
				if (Main.Allies.HideUnassigned && buildingId==0 && !r.fragmentsAmount) continue
				if (Main.Allies.HideEmptyRooms && buildingId!=0 && !r.allyId) continue
				if (r.planKey) Main.Allies.planRows[r.planKey] = r;
				r.entityId = buildingId;
				let level = Main.Allies.plannedLevel(r);

				html+=`<tr class="allyRoomRow ${r.fragmentsAmount?"fragmented":""}" data-rarity="${r.allyRarity}" data-name="${FH.HTML.escapeHtml((r.allyName || '').toLowerCase())}"${r.planKey ? ` data-plan="${r.planKey}"` : ''}>
							<td class="tdmin">${r.planKey ? `<input type="checkbox" class="ally-select game-cursor" data-key="${r.planKey}" ${Main.Allies.selected.has(r.planKey) ? 'checked' : ''}>` : ''}</td>
	 						<td class="tdmin">${Main.Allies.portrait(r.allyId)}</td>
						   	<td class="wsnw">
								${r.allyName || ""}${r.fragmentsAmount?srcLinks.icons("icon_tooltip_fragment") + r.fragmentsAmount+"/"+r.fragmentsNeeded:""}
								${r.allyId ? '<br /><small' : '<span'} ${buildingId!=0?`class="helperTT" 
									data-id="${buildingId}" 
									data-era="${Technologies.InnoEraNames[Main.CityMapData[buildingId].level]}"
									data-callback_tt="building" 
									`:``}
								>
									${r.buildingName || ""}
									${buildingId!=0?`<img class="show-entity clickable" data-id="${buildingId}" src="${ FH.extUrl + 'images/hud/open-eye.png'}">`:""}
								${r.allyId ? '</small>' : '</span>'}
							</td>
						   	<td class="wsnw ally-rarity" data-number="${Main.Allies.rarityOrder.indexOf(Main.Allies.plannedRarity(r))}">${r.planKey ? Main.Allies.rarityButton(r) : (Main.Allies.rarityStars(r.allyRarity) || '-')}</td>
						   	<td class="ally-level" data-number="${(level || 0)}">${r.planKey ? Main.Allies.levelInput(r, level) : (r.allyLevel || "")}</td>
							${Main.Allies.boostCells(r, level)}
						</tr>`;
				
				// gather sums of all boosts
				if (buildingId!=0 && r.allyBoosts !== null) {
					for (let boost of Main.Allies.boostsArray(r.allyBoosts)) {
						let bBoost = Main.Allies.buildingBoostSums.find(x => x.type === boost.type && x.targetedFeature === boost.feature);
						if (bBoost)
							bBoost.value += boost.value;
						else
							Main.Allies.buildingBoostSums.push({type: boost.type, targetedFeature: boost.feature, value: boost.value});
					}
				}
			}
			Main.Allies.buildingBoostSums.sort((a, b) => {
				if (a.type < b.type) return -1
				if (a.type > b.type) return 1
				return 0
			});
			Main.Allies.buildingBoostSums.sort((a, b) => {
				if (a.targetedFeature < b.targetedFeature) return -1
				if (a.targetedFeature > b.targetedFeature) return 1
				return 0
			});
			html+=`</tbody><tr><td colspan="20" id="AllyBoostSums" class="text-center dark-bg"></td></tr></table>`

			$('#AllyListOverview').html(html).promise().done(function () {
				AllySkills.BindPopups($('#AllyListTable'));
				// Filled on opening, so that the skills follow the planned level
				$('#AllyListTable').on('click', '.ally-rarity-btn', function (e) {
					e.stopImmediatePropagation();
					let $popup = $(this).next('.ally-popup'),
						wasOpen = $popup.is(':visible');
					$('.ally-popup').hide();
					if (!wasOpen) $popup.html(Main.Allies.rarityPopup(this.dataset.key)).show();
				});
				$('#AllyListTable').tableSorter();
			})
			Main.Allies.applyFilter();

			// The table header sticks right below the bar, which gets higher when it wraps in a narrow window.
			let bar = $('.ally-overview-bar')[0];
			Main.Allies.barObserver?.disconnect();
			Main.Allies.barObserver = new ResizeObserver(() => bar.parentElement?.style.setProperty('--bar-height', Math.floor(bar.getBoundingClientRect().height) + 'px'));
			Main.Allies.barObserver.observe(bar);

			FH.HTML.on('AllyList', 'change', '.ally-select', function () {
				this.checked ? Main.Allies.selected.add(this.dataset.key) : Main.Allies.selected.delete(this.dataset.key);
				Main.Allies.updateSelection();
			});
			FH.HTML.on('AllyList', 'change', '#AllySelectAll', function () {
				for (let key of Main.Allies.visiblePlanKeys()) {
					this.checked ? Main.Allies.selected.add(key) : Main.Allies.selected.delete(key);
					$(`#AllyListTable tr[data-plan="${key}"] .ally-select`).prop('checked', this.checked);
				}
				Main.Allies.updateSelection();
			});

			// While typing, the box isn't corrected: "8" on the way to "80" would jump to the current level
			FH.HTML.on('AllyList', 'input', '.ally-plan', function () {
				Main.Allies.setPlan(this.dataset.key, +this.value);
				Main.Allies.updatePlan();
			});
			FH.HTML.on('AllyList', 'change', '.ally-plan', function () {
				this.value = Main.Allies.plannedLevel(Main.Allies.planRows[this.dataset.key]);
			});
			FH.HTML.on('AllyList', 'change', '.ally-rarity-popup input', function () {
				Main.Allies.setRarity(this.dataset.key, this.value);
				Main.Allies.updatePlan();
			});
			FH.HTML.on('AllyList', 'change', '#AllyPlanAll', function () {
				for (let key of Main.Allies.targetKeys()) {
					let level = Main.Allies.setPlan(key, +this.value);
					$(`#AllyListTable tr[data-plan="${key}"] .ally-plan`).val(level);
				}
				Main.Allies.updatePlan();
			});
			FH.HTML.on('AllyList', 'click', '#AllyPlanReset', () => {
				Main.Allies.plan = {};
				Main.Allies.rarityPlan = {};
				Main.Allies.updateAllyList();
			});
			AllySkills.Update();
			return rooms
		},

		plannedLevel: (r) => Math.max(r.allyLevel || 0, Main.Allies.plan[r.planKey] || 0),

		maxLevel: (rarity) => Main.Allies.rarities?.[rarity]?.maxLevel || 100,

		plannedRarity: (r) => Main.Allies.rarityPlan[r.planKey] || r.allyRarity,

		// The position in the ally's own list of rarities, which evolve in this order
		rarityIndex: (allyId, rarity) => Main.Allies.meta[allyId]?.rarityInfo.findIndex(info => info.rarity.value === rarity) ?? -1,

		levelInput: (r, level) => `<input type="number" class="ally-plan${level > r.allyLevel ? ' text-success text-bold' : ''}" data-key="${r.planKey}"
			min="${r.allyLevel}" max="${Main.Allies.maxLevel(Main.Allies.plannedRarity(r))}" value="${level}">`,

		rarityButton: (r) => {
			let rarity = Main.Allies.plannedRarity(r);
			return `<button type="button" class="ally-rarity-btn game-cursor${rarity != r.allyRarity ? ' planned' : ''}" data-key="${r.planKey}">${Main.Allies.rarityStars(rarity)}</button>
				<div class="ally-popup ally-rarity-popup"></div>`;
		},

		// The current rarity and each higher one, with what it adds at the planned level and what the evolution costs from now
		rarityPopup: (key) => {
			let A = Main.Allies, r = A.planRows[key];
			if (!r) return '';
			let level = A.plannedLevel(r),
				planned = A.plannedRarity(r),
				era = AllySkills.GetEra(r.entityId),
				lines = (A.meta[r.allyId]?.rarityInfo || []).slice(Math.max(A.rarityIndex(r.allyId, r.allyRarity), 0)).map(info => ({
					rarity: info.rarity.value,
					skills: AllySkills.GetSkills(r.allyId, info.rarity.value, level, era),
					cost: A.evolutionCost(r.allyId, r.allyRarity, info.rarity.value)
				})),
				// Every line gets the same cells, so that the numbers line up in columns
				skillColumns = Math.max(0, ...lines.map(line => line.skills.length)),
				resources = [...new Set(lines.flatMap(line => Object.keys(line.cost)))],
				cells = (icon, number, cls = '') => icon ? `<span class="ally-rarity-icon ${cls}">${icon}</span><span class="text-right">${number}</span>` : '<span></span><span></span>';

			return `<div class="p5">${FH.t('Boxes.AllyList.Level')} ${level}</div>` + lines.map(line => `<label class="game-cursor">
					<span><input type="radio" name="ally-rarity-${key}" value="${line.rarity}" data-key="${key}" ${line.rarity == planned ? 'checked' : ''}></span>
					<span>${A.rarityStars(line.rarity)}</span>
					${Array.from({length: skillColumns}, (_, i) => cells(line.skills[i]?.icon, line.skills[i]?.number)).join('')}
					${resources.map(id => cells(line.cost[id] && srcLinks.icons(id), FH.HTML.Format(line.cost[id]), 'ally-rarity-res')).join('')}
				</label>`).join('');
		},

		// Each step's cost is stored with the rarity before the evolution
		evolutionCost: (allyId, from, to) => {
			let infos = Main.Allies.meta[allyId]?.rarityInfo || [], sum = {};
			for (let i = Math.max(Main.Allies.rarityIndex(allyId, from), 0); i < Main.Allies.rarityIndex(allyId, to); i++) {
				for (let [id, amount] of Object.entries(infos[i].evolutionCost?.resources || {})) sum[id] = (sum[id] || 0) + amount;
			}
			return sum;
		},

		hasPlan: (r) => Main.Allies.plannedLevel(r) > r.allyLevel || Main.Allies.plannedRarity(r) != r.allyRarity,

		// Heroic Scrolls from one level to another; the game keeps a cost table per ally
		levelCost: (allyId, from, to) => {
			let costs = Main.Allies.meta[allyId]?.levelUpCosts, sum = 0;
			for (let l = from + 1; l <= to; l++) sum += costs?.[l]?.resources?.historical_allies_train_manual_1 || 0;
			return sum;
		},

		boostCells: (r, level) => {
			let now = Main.Allies.boostsArray(r.allyBoosts),
				planned = Main.Allies.boostsArray(Main.Allies.getAllyBoosts(r.allyId, level, Main.Allies.plannedRarity(r))),
				value = (list, b) => list.find(x => x.type == b.type && x.feature == b.feature)?.value || 0;

			return Main.Allies.boostList.map(b => {
				let v = value(planned, b), gain = v - value(now, b);
				return `<td class="ally-boost" data-number="${v}">${v || '-'}${gain ? ` <span class="text-success">+${gain}</span>` : ''}</td>`;
			}).join('');
		},

		// Stores the level within the limits of the copy and updates its row; returns the level
		setPlan: (key, value) => {
			let A = Main.Allies, r = A.planRows[key];
			if (!r) return;
			let level = Math.min(Math.max(value || 0, r.allyLevel), A.maxLevel(A.plannedRarity(r)));
			if (level > r.allyLevel) A.plan[key] = level;
			else delete A.plan[key];

			let $row = $(`#AllyListTable tr[data-plan="${key}"]`);
			$row.find('.ally-level').attr('data-number', level);
			$row.find('.ally-plan').toggleClass('text-success text-bold', level > r.allyLevel);
			A.updateBoostCells(key);
			return level;
		},

		// Leaves the popup open, so that the choice can still be changed
		setRarity: (key, rarity) => {
			let A = Main.Allies, r = A.planRows[key];
			if (!r) return;
			if (rarity != r.allyRarity) A.rarityPlan[key] = rarity;
			else delete A.rarityPlan[key];

			let $row = $(`#AllyListTable tr[data-plan="${key}"]`);
			$row.find('.ally-rarity').attr('data-number', A.rarityOrder.indexOf(rarity));
			$row.find('.ally-rarity-btn').toggleClass('planned', rarity != r.allyRarity).html(A.rarityStars(rarity));
			A.updateBoostCells(key);
		},

		updateBoostCells: (key) => {
			let A = Main.Allies, r = A.planRows[key],
				$row = $(`#AllyListTable tr[data-plan="${key}"]`);
			$row.find('.ally-boost').remove();
			$row.find('.ally-level').after(A.boostCells(r, A.plannedLevel(r)));
		},

		visiblePlanKeys: () => Object.keys(Main.Allies.planRows).filter(key => $(`#AllyListTable tr[data-plan="${key}"]`)[0]?.style.display !== 'none'),

		// The rows that the "All" box sets: the ticked ones among the visible rows, or every visible row when none is ticked
		targetKeys: () => {
			let visible = Main.Allies.visiblePlanKeys(),
				ticked = visible.filter(key => Main.Allies.selected.has(key));
			return ticked.length ? ticked : visible;
		},

		updateSelection: () => {
			let visible = Main.Allies.visiblePlanKeys(),
				ticked = visible.filter(key => Main.Allies.selected.has(key)).length;
			$('#AllyPlanAllLabel').text(ticked ? `${FH.t('XPlan.Buttons.Selection')} (${ticked})` : FH.t('Boxes.Stats.BtnAll'));
			$('#AllySelectAll').prop({checked: ticked > 0 && ticked === visible.length, indeterminate: ticked > 0 && ticked < visible.length});
		},

		// The scroll total follows the filters; the boost sums below the table count every copy in a building, as before
		updatePlan: () => {
			let A = Main.Allies, scrolls = 'historical_allies_train_manual_1', need = 0, otherNeed = {}, gains = {};
			if (!$('#AllyPlanTotal').length) return;

			// Evolution scrolls join the level scrolls; any other evolution resource gets its own figure
			for (let key of A.visiblePlanKeys()) {
				let r = A.planRows[key];
				need += A.levelCost(r.allyId, r.allyLevel, A.plannedLevel(r));
				for (let [id, amount] of Object.entries(A.evolutionCost(r.allyId, r.allyRarity, A.plannedRarity(r)))) {
					if (id == scrolls) need += amount;
					else otherNeed[id] = (otherNeed[id] || 0) + amount;
				}
			}

			for (let r of Object.values(A.planRows)) {
				if (!r.buildingName || !A.hasPlan(r)) continue;
				let now = A.boostsArray(r.allyBoosts);
				for (let b of A.boostsArray(A.getAllyBoosts(r.allyId, A.plannedLevel(r), A.plannedRarity(r)))) {
					let id = b.type + '|' + b.feature;
					gains[id] = (gains[id] || 0) + b.value - (now.find(x => x.type == b.type && x.feature == b.feature)?.value || 0);
				}
			}
			$('#AllyBoostSums').html(A.boosts(A.buildingBoostSums.map(b => {
				let gain = gains[b.type + '|' + b.targetedFeature] || 0;
				return {...b, value: b.value + gain, gain};
			})));

			// The bar is the stock; the filled part is what the plans use, all of it in red when they need more
			let stock = FH.RessourceStock?.[scrolls] || 0,
				left = stock - need,
				used = stock ? Math.min(need / stock, 1) * 100 : (need ? 100 : 0);
			$('#AllyPlanTotal').html(`${srcLinks.icons(scrolls)}
				<span class="wsnw">${FH.t('Boxes.Technologies.DescRequired')}: <b>${FH.HTML.Format(need)}</b></span>
				<div class="ally-plan-chart"><div class="${left < 0 ? 'over' : ''}" style="width:${used}%"></div></div>
				<span class="wsnw">${FH.t('Boxes.Technologies.DescInStock')}: ${FH.HTML.Format(stock)}
				${need ? `(<b class="${left < 0 ? 'text-danger' : 'text-success'}">${left > 0 ? '+' : ''}${FH.HTML.Format(left)}</b>)` : ''}</span>
				${Object.entries(otherNeed).map(([id, amount]) => {
					let have = FH.RessourceStock?.[id] || 0;
					return `<span class="wsnw">${srcLinks.icons(id)} <b class="${amount > have ? 'text-danger' : 'text-success'}">${FH.HTML.Format(amount)}</b> / ${FH.HTML.Format(have)}</span>`;
				}).join('')}`);
		},

		rarityStars: (r) => {
			if (!r || r=="") return ""
			let i = Object.keys(Main.Allies.rarities).indexOf(r)
			if (i==-1) return `<img style="filter: drop-shadow(0px 2px 2px black)" src="${srcLinks.get(`/shared/icons/when_motivated.png`, true)}">`;
			if (i==0) return `<img style="margin-left:-3px" src="${FH.extUrl}js/web/x_img/rarity_0.png" />`;
			let ret=""					
			let star = `<img style="margin-left:-3px" src="${srcLinks.get(`/historical_allies/portraits/historical_allies_portrait_rarity_icon.png`, true)}">`
			for (let j = 0; j < i; j++) {
				ret += star
				star = `<img style="margin-left:-15px" src="${srcLinks.get(`/historical_allies/portraits/historical_allies_portrait_rarity_icon.png`, true)}">`
			}
			return ret
		},
				
		boosts: (boosts) => {
			let feature = {
				"all":"",
				"battleground":"_gbg",
				"guild_expedition":"_gex",
				"guild_raids":"_gr"
			}
			let ret=""
			for (let b of boosts||[]) {
				ret+=`<span class="${b.targetedFeature}">${srcLinks.icons(b.type+feature[b.targetedFeature])} ${b.value + Boosts.percent(b.type)}${b.gain ? ` <span class="text-success">+${b.gain}</span>` : ''}</span>`
			}
			return ret
		},

		boostsArray: (boosts) => {
			let ret = [];
			for (let b of boosts||[]) {
				let combinedBoosts = Boosts.Mapper[b.type];
				if (combinedBoosts) {
					for (let type of combinedBoosts) {
						let foundBoost = ret.find(x => x.feature === b.targetedFeature && x.type === type);
						if (foundBoost)
							foundBoost.value += b.value;
						else
						ret.push({'feature':b.targetedFeature,'value':b.value,'type':type})
					}
				}
				else {
				let foundBoost = ret.find(x => x.feature === b.targetedFeature && x.type === b.type);
				if (foundBoost)
					foundBoost.value += b.value;
				else
					ret.push({feature:b.targetedFeature,value:b.value,type:b.type});
				}
			}
			return ret;
		},

		ShowSettings: () => {
			let autoOpen = Settings.GetSetting('ShowAllyList');

			let h = [];
			h.push(`<p><label><input id="allyListAutoOpen" type="checkbox" ${(autoOpen === true) ? ' checked="checked"' : ''} />${FH.t('Boxes.Settings.Autostart')}</label></p>`);
			h.push(`<p><button class="btn btn-green" onclick="FH.Main.Allies.SaveSettings()" id="save-ally-settings" >${FH.t('Boxes.Settings.Save')}</button></p>`);

			$('#AllyListSettingsBox').html(h.join(''));
		},

		SaveSettings: () => {
			let value = false;
			if ($("#allyListAutoOpen").is(':checked'))
				value = true;
			FH.Storage.setItem('ShowAllyList', value);
			
			$(`#AllyListSettingsBox`).remove();
		},


	},

	/**
	 * Determine ark bonus globally
	 *
	 * @param LimitedBonuses
	 */
	SetArkBonus: (LimitedBonuses) => {
		let ArkBonus = 0;

		for (let i in LimitedBonuses) {

			if (!LimitedBonuses.hasOwnProperty(i)) { break }

			if (LimitedBonuses[i].type === 'contribution_boost') {
				ArkBonus += LimitedBonuses[i].value;
			}
		}

		Main.updateArkBonus(ArkBonus,"Limited Bonuses");
	},


	SetArkBonus2: () => {
		let ArkBonus = 0;

		for (let i of Object.values(Main.CityMapData).filter(x => x?.bonus?.type === "contribution_boost")) {
			ArkBonus += i.bonus.value;
		}

		Main.updateArkBonus(ArkBonus,"City Map");
	},


	/**
	 * Updates the ArkBonus value if the new value is greater than the current value stored
	 * in Main.ArkBonus. If the ArkBonus is updated and the current value was greater than 0,
	 * a developer log is optionally shown as a toast message in developer mode.
	 *
	 * @param {number} ArkBonus - The new ArkBonus value to set.
	 * @param {string} Source - A string representing the source or origin of the update.
	 */
	updateArkBonus:(ArkBonus, Source)=>{
		if (ArkBonus > Main.ArkBonus) {
			if (Main.ArkBonus > 0) {
				const s = `SetArkBonus: updated ArkBonus from ${Main.ArkBonus} to ${ArkBonus} by ${Source}`;
				if (FH.BaseData.devMode === 'true') {
					FH.HTML.ShowToastMsg({
						show: true,
						head: 'Developer log',
						text: s,
						type: 'info',
						hideAfter: 20000,
					});
				}
			}
			Main.ArkBonus = ArkBonus;
		}
	},

	/**
	 * Player information Updating message list & Website data
	 *
	 * @param d
	 * @param Source
	 * @param ListType
	 * @constructor
	 */
	UpdatePlayerDict: (d, Source, ListType = undefined) => {
		if (Source === 'Conversation') {
			for (let i in d['messages']) {
				if (!d['messages'].hasOwnProperty(i))
					continue;

				let Message = d['messages'][i];

				if (Message.sender !== undefined) {
					Main.UpdatePlayerDictCore(Message.sender);
				}
			}
		}

		else if (Source === 'LGOverview' && d[0]) {
			Main.UpdatePlayerDictCore(d[0].player);
		}

		else if (Source === 'LGContributions') {
			for (let i in d) {
				if (!d.hasOwnProperty(i))
					continue;

				Main.UpdatePlayerDictCore(d[i].player);
			}
		}

		else if (Source === 'PlayerList') {
			for (let i in d) {
				if (!d.hasOwnProperty(i))
					continue;

				Main.UpdatePlayerDictCore(d[i]);
			}

			if (ListType === 'getNeighborList') {
				FH.Players.NeighborsUpdated = true;
			}
			else if (ListType === 'getClanMemberList') {
				FH.Players.GuildUpdated = true;
			}
			else if (ListType === 'getFriendsList') {
				FH.Players.FriendsUpdated = true;
			}

			if ($('#moppelhelper').length > 0) {
				EventHandler.CalcMoppelHelperBody();
			}
		}
	},


	/**
	 * Update player information
	 *
	 * @param Player
	 * @constructor
	 */
	UpdatePlayerDictCore: (Player) => {

		let PlayerID = Player['player_id'];
		let HasGuildPermission = ((FH.Guild.Permission & GuildMemberStat.GuildPermission_Leader) > 0 || (FH.Guild.Permission & GuildMemberStat.GuildPermission_Founder) > 0);

		if (PlayerID !== undefined) {
			if (FH.Players.Dict[PlayerID] === undefined) FH.Players.Dict[PlayerID] = {
										Activity: (Player['is_friend'] || (Player['is_guild_member'] && HasGuildPermission)) ? 0 : undefined
									};

			FH.Players.Dict[PlayerID]['PlayerID'] = PlayerID;
			if (Player['name'] !== undefined) FH.Players.Dict[PlayerID]['PlayerName'] = Player['name'];
			if (Player['clan'] !== undefined) FH.Players.Dict[PlayerID]['ClanName'] = Player['clan']['name'];
			if (Player['clan_id'] !== undefined) FH.Players.Dict[PlayerID]['ClanId'] = Player['clan_id'];
			if (Player['avatar'] !== undefined) FH.Players.Dict[PlayerID]['Avatar'] = Player['avatar'];
			if (Player['is_neighbor'] !== undefined) FH.Players.Dict[PlayerID]['IsNeighbor'] = Player['is_neighbor'];
			if (Player['is_guild_member'] !== undefined) FH.Players.Dict[PlayerID]['IsGuildMember'] = Player['is_guild_member'];
			if (Player['is_friend'] !== undefined) FH.Players.Dict[PlayerID]['IsFriend'] = Player['is_friend'];
			if (Player['is_self'] !== undefined) FH.Players.Dict[PlayerID]['IsSelf'] = Player['is_self'];
			if (Player['score'] !== undefined) FH.Players.Dict[PlayerID]['Score'] = Player['score'];
			if (Player['won_battles'] !== undefined) FH.Players.Dict[PlayerID]['WonBattles'] = Player['won_battles'];
			if (Player['activity'] !== undefined) FH.Players.Dict[PlayerID]['Activity'] = Player['activity'];
			if (Player['era'] !== undefined) FH.Players.Dict[PlayerID]['Era'] = Player['era'];
		}
	},

	/**
	 * Updates the inventory
	 *
	 * @param Items
	 */
	UpdateInventory: (Items) => {
		//Main.Inventory = {};
		for (let i = 0; i < Items.length; i++) {
			let ID = Items[i]['id'];
			Main.Inventory[ID] = Items[i];
		}
		Main.InventoryUpdateEvent.trigger();
	},


	/**
	 * Updates the inventory
	 *
	 * @param Item
	 */
	UpdateInventoryItem: (Item) => {
		let ID = Item['id'];
		Main.Inventory[ID] = Item;
		Main.InventoryUpdateEvent.trigger();
	},


	/**
	 * Updates the inventory
	 *
	 * @param Item
	 */
	UpdateInventoryAmount: (Item) => {
			let ID = Item[0],
			Amount = Item[1];
			try {
				Main.Inventory[ID].inStock = Amount;
			} catch (e) {
			}
			Main.InventoryUpdateEvent.trigger();
	},

	UpdateInventoryAmount2: (Item) => {
			let ID = Item.id,
			Amount = Item.amount,
			receivedAt = Item.receivedAt;
			try {
				if (!(Main.Inventory[ID]?.receivedAt > receivedAt)) {
					Main.Inventory[ID].inStock = Amount;
				}
			} catch (e) {
			}
			Main.InventoryUpdateEvent.trigger();
	},


	/**
	 * Updates a building from CityMapData or CityMapEraOutpost
	 *
	 * @param Buildings
	 * */
	UpdateCityMap: (Buildings) => {
		for (let b of Buildings) {
			if (b.player_id !== FH.Player.ID) continue; // Foreign building (z.B. visting neighbor and opening a GB)

			if (FH.ActiveMap === "era_outpost" || FH.ActiveMap === "cultural_outpost" || FH.ActiveMap === "guild_raids" || FH.ActiveMap === "stellar_city") {
				CityMap[FH.ActiveMap].data[b.id] = b;
			} 
			else {
				Main.CityMapData[b.id] = b;
				CityBuildings.updateBuildingState(b.id, b);
				// if (b?.bonus?.type === "contribution_boost") Main.SetArkBonus2();
			}
		}
		FPCollector.CityMapDataNew = Buildings;
		Main.CityMapUpdateEvent.trigger();
	},


	/**
	 * Collect titles of the chats
	 *
	 * @param d
	 * @param refresh
	 */
	setConversations: (d, refresh = false) => {

		// If the cache is empty, read out the memory.
		if (Main.Conversations.length === 0 && refresh)
		{
			let StorageHeader = FH.Storage.getItem('ConversationsHeaders');
			if (StorageHeader !== null) {
				Main.Conversations = JSON.parse(StorageHeader);
			}
		}
		let day = Math.floor(Date.now()/86400000);
		let LCUindex = Main.Conversations.findIndex((obj) => (obj.id === "__lastCleanup"));
		let LCU = day;
		if (LCUindex === -1) {
			Main.Conversations.forEach( (obj) => obj.lastSeen = day);
			Main.Conversations.push({
				id: "__lastCleanup",
				LCU: day,
				lastSeen: day
			})
		} else {
			LCU = Main.Conversations[LCUindex]["LCU"];
			Main.Conversations[LCUindex]["lastSeen"] = day;
		}

		if (d['teasers'])
		{
			for (let k in d['teasers'])
			{
				if (!d['teasers'].hasOwnProperty(k)) {
					continue;
				}

				let key = Main.Conversations.findIndex((obj) => (obj.id === d['teasers'][k]['id']));

				// Is a key already available?
				if (key !== -1) {
					Main.Conversations[key]['type'] = d['type'];
					Main.Conversations[key]['title'] = d['teasers'][k]['title'];
					Main.Conversations[key]['hidden'] = d['teasers'][k]['isHidden'];
					Main.Conversations[key]['favorite'] = d['teasers'][k]['isFavorite'];
					Main.Conversations[key]['important'] = d['teasers'][k]['isImportant'];
					Main.Conversations[key]['lastSeen'] = day;
				}
				// → Create key
				else {
					Main.Conversations.push({
						type: d['type'],
						id: d['teasers'][k]['id'],
						title: d['teasers'][k]['title'],
						hidden: d['teasers'][k]['isHidden'],
						favorite: d['teasers'][k]['isFavorite'],
						important: d['teasers'][k]['isImportant'],
						lastSeen: day
					});
				}

			}

		}

		if (Main.Conversations.length > 0)
		{
			//cleanup of entries that have not been seen for more than a month - executes once per day
			if (LCU != day) {
				Main.Conversations[LCUindex]["LCU"] = day;
				Main.Conversations = Main.Conversations.filter(obj => obj.lastSeen +30 > day);
			}
			// Dopplungen entfernen und Daten lokal abspeichern
			Main.Conversations = [...new Set(Main.Conversations.map(s => JSON.stringify(s)))].map(s => JSON.parse(s));
			FH.Storage.setItem('ConversationsHeaders', JSON.stringify(Main.Conversations));
		}
	},


	/**
	 * Get a jSON via Ajax
	 *
	 */
	loadJSON: (url, callback) => {

		let xobj = new XMLHttpRequest();
		xobj.overrideMimeType("application/json");
		xobj.open('GET', url, true);
		xobj.onreadystatechange = function () {
			if (xobj.readyState === 4 && xobj.status === 200) {
				callback(xobj.responseText);
			}
		};
		xobj.send(null);
	},


	/**
	 * Loads a file from a given URL
	 *
	 * @param url
	 * @param callback
	 */
	loadFile: (url, callback) => {

		let xhr = new XMLHttpRequest();
		xhr.open('GET', url, true);
		xhr.responseType = 'blob';
		xhr.onreadystatechange = function () {
			if (xhr.readyState === 4 && xhr.status === 200)
			{
				let reader = new FileReader();
				reader.readAsArrayBuffer(xhr.response);
				reader.onload = function (e) {
					callback(e.target.result);
				};
			}
			else {
				callback(false);
			}
		};
		xhr.send();

	},


	ClearText: (text) => {
		let RegEx = new RegExp(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi);

		return text.replace(RegEx, '');
	},


	/**
	 * Create a blob for file download
	 *
	 * @param Blob
	 * @param FileName
	 * @constructor
	 */
	ExportFile: (Blob, FileName) => {
		// Browsercheck
		let isIE = !!document.documentMode;

		if (isIE) {
			window.navigator.msSaveBlob(Blob, FileName);
		}
		else {
			let url = window.URL || window.webkitURL,
				link = url.createObjectURL(Blob),
				a = document.createElement('a');

			a.download = FileName;
			a.href = link;
			document.body.appendChild(a);
			a.click();
			document.body.removeChild(a);

			// release the blob
			setTimeout(() => url.revokeObjectURL(link), 10000);
		}
	},


	Inactives: {
		list:[],
		ignore: JSON.parse(FH.Storage.getItem("LimitedBuildingsIgnoreList")||'[]'),

		check: () => {
			//get list of buildings for which an alert is already set
			let LB = JSON.parse(FH.Storage.getItem("LimitedBuildingsAlertSet")||'{}')
			//get list of expired limited buildings in city
			let list = Object.values(Main.CityMapData).filter(value => !!value.decayedFromCityEntityId).map(value => value.id);
			//remove buildings that were already tracked and that should have just triggered an alert
			for (let i = list.length-1;i>=0;i--) {
				if (LB[list[i]] || Main.Inactives.ignore.includes(Main.CityMapData[list[i]].cityentity_id)) {
					list.splice(i,1)
				}
			}
			Main.Inactives.list = [...new Set(list.map(x=>Main.CityMapData[x].cityentity_id))];
			
			//remove tracked buildings if time ran out
			for (let x in LB) {
				if (!LB[x]) continue;
				if (LB[x]<(GameTime-GameTime.Offset)*1000) delete LB[x];
				FH.Storage.setItem("LimitedBuildingsAlertSet",JSON.stringify(LB));
			}
			if(!Settings.GetSetting('ShowBuildingsExpired')){
				return;
			}
			//create instant alert for currently expired buildings		
			if (list.length > 0) {
					const data = {
					title: FH.t("InactiveBuildingsAlert.title"),
					body: list.map(x=>Main.CityEntities[Main.CityMapData[x].cityentity_id].name).join("\n"),
					expires: moment().add(1,"seconds").valueOf(),
					repeat: -1,
					persistent: true,
					tag: '',
					category: 'event',
					vibrate: false,
					actions: [{title:"OK"}]
				};
		
				Main.sendExtMessage({
					type: 'alerts',
					playerId: FH.Player.ID,
					action: 'create',
					data: data,
				})
			}
			let buildings = Object.values(Main.CityMapData)
			for (let building of buildings) {
				// set alerts for limited buildings that will run out in the future and that have no alert yet
				if (!LB[building.id] && Main.CityEntities[building.cityentity_id]?.components?.AllAge?.limited?.config?.expireTime) {
					const data = {
						title: FH.t("InactiveBuildingsAlert.title"),
						body: Main.CityEntities[Main.CityEntities[building.cityentity_id]?.components?.AllAge?.limited?.config?.targetCityEntityId].name,
						expires: (Main.CityEntities[building.cityentity_id]?.components?.AllAge?.limited?.config?.expireTime + building.state.constructionFinishedAt - GameTime.Offset)*1000,
						repeat: -1,
						persistent: true,
						tag: '',
						category: 'event',
						vibrate: false,
						actions: [{title:"OK"}]
					};
			
					Main.sendExtMessage({
						type: 'alerts',
						playerId: FH.Player.ID,
						action: 'create',
						data: data,
					}).then((aId) => {
						LB[building.id]=(Main.CityEntities[building.cityentity_id]?.components?.AllAge?.limited?.config?.expireTime + building.state.constructionFinishedAt - GameTime.Offset)*1000;
						FH.Storage.setItem("LimitedBuildingsAlertSet",JSON.stringify(LB));
					})
				}
			}
		},

		showSettings: ()=> {

			if ($('#inactivesSettingsBox').length === 0) {
				FH.HTML.Box({
					id: 'inactivesSettingsBox',
					title: FH.t('Boxes.InactivesSettings.Title'),
					auto_close: true,
					dragdrop: true,
					minimize: true,
					resize: true,
					scrollable: true,
				});
	
				//FH.HTML.AddCssFile('auctions');
			}
			Main.Inactives.updateSettings();
		},

		updateSettings:()=>{ 
			let t=[];
			t.push(`<h2 class="p5">${FH.t('Boxes.InactivesSettings.Toggle')}</h2><ul class="simpleList clickable">`);
			for (let id of Main.Inactives.ignore) {
				if (!Main.CityEntities[id]) continue;
				t.push(`<li class="inactivesIgnoreToggle bg-red" data-id="${id}" title="${FH.t('Boxes.InactivesSettings.NoAlert')}">
					<s>${Main.CityEntities[id].name}</s></li>`);
			}
			
			for (let id of Main.Inactives.list) {
				if (!Main.CityEntities[id]) continue;
				t.push(`<li class="inactivesIgnoreToggle" data-id="${id}" title="${FH.t('Boxes.InactivesSettings.AlertActive')}">
				<img src="${FH.extUrl}images/menu/alerts.png" class="smallIcon" /> ${Main.CityEntities[id].name}</li>`);
			}
			t.push(`</ul>`);
			
			$('#inactivesSettingsBoxBody').html(t.join(''));
			
			$('.inactivesIgnoreToggle').on("click", (e) => {
				let id = e.currentTarget.dataset.id;
				let i = Main.Inactives.ignore.findIndex(x => x==id);
				if (i>=0) {
					Main.Inactives.ignore.splice(i,1);
					Main.Inactives.list.push(id);
				} else {
					i = Main.Inactives.list.findIndex(x => x==id);
					Main.Inactives.list.splice(i,1);
					Main.Inactives.ignore.push(id);

				};
				FH.Storage.setItem("LimitedBuildingsIgnoreList",JSON.stringify(Main.Inactives.ignore));
				Main.Inactives.updateSettings();
			});
		},
	},


	UpdateActiveMap: (map)=>{
		FH.ActiveMap = map
		FH.proxy.triggerCustomHandler("ActiveMapUpdated");
	}
};

if (window.FHBgApiHandler !== undefined && window.FHBgApiHandler instanceof Function) {
	FH.BgApiHandler = window.FHBgApiHandler;
	delete window.FHBgApiHandler;
}

FH.Main = Main;
FH.ExistenceConfirmed = ExistenceConfirmed;
FH.GameTime = GameTime;

console.log('Forge Hammer version ' + FH.BaseData.extVersion + ' started' + '. ID: ' + FH.BaseData.extID);
console.log(navigator.userAgent);

})();
