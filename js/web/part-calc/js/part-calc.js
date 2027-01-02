/*
 * Copyright (C) 2026 FoE-Helper team - All Rights Reserved
 * Copyright (C) 2026 Forge Hammer
 * Licensed under AGPL - See LICENSE.md for full license details.
*/

// leveled alien GB
FH.proxy.addWsHandler('OtherPlayerService', 'newEvent', data => {
	if (!FH.Main.CurrentGB.Entity || !FH.Main.CurrentGB.Rankings) return; // Noch kein LG offen
	if (data.responseData['type'] !== 'great_building_contribution') return; // Nur LG Events
	if (!data.responseData['other_player']) return; // Nur fremde LGs
	if (data.responseData['other_player']['player_id'] !== FH.Main.CurrentGB.Entity['player_id']) return; // Selber Spieler

	let Entity = Object.values(FH.Main.CityEntities).find(obj => (obj['name'] === data.responseData['great_building_name']));
	if (!Entity) return; // GB not found

	if (Entity['id'] !== FH.Main.CurrentGB.Entity['cityentity_id']) return; // Selbes LG

	if ($('#OwnPartBox').length > 0) {
		let NewLevel = data.responseData['level'];
		Parts.CalcBody(NewLevel);
		if (Parts.PlayInfoSound) {
			FH.helper.sounds.play("Calculator");
		}
	}
});

FH.proxy.addHandler("GreatBuildingsService","getConstruction", (data,postData) => {
	if ($('#OwnPartBox').length === 0 && FH.Storage.getItem('CalcAutoOpen') == 'true' && postData[0].requestData[1] !== FH.Player.ID) {
		Parts.View = 'calculator';
		Parts.Show();
	}
	if ($('#OwnPartBox').length === 0 && FH.Storage.getItem('OwnPartAutoOpen') == 'true') 
		Parts.Show();
});

FH.proxy.addHandler("all","all", (data,postData) => {
	if (!Parts.allowCopyPlaceSetting) return;
	if (["GreatBuildingsService.unlockLevel","GreatBuildingsService.getConstruction"].includes(data.requestClass + "." + data.requestMethod)) {
		Parts.allowCopyPlace = true;
		Parts.allowCopyPlaceSetting = false;
		setTimeout(()=>{Parts.allowCopyPlaceSetting = true}, 2000)
	} else if (	![
		"BlueprintService.getGreatBuildingInventoryForGreatBuilding",
		"BlueprintService.unlockLevel",
		"CityMapService.reset",
		"CityMapService.updateEntity",
		"GreatBuildingsService.contributeForgePoints",
		"GreatBuildingsService.getAvailablePackageForgePoints",
		"GreatBuildingsService.getConstructionRanking",
		"GreatBuildingsService.getUnlockCosts",
		"GreatBuildingsService.getOtherPlayerOverview",
		"InventoryService.getItemAmount",
		"InventoryService.updateItem",
		"MessageService.newMessage",
		"QuestService.getQuestCategoryTimes",
		"QuestService.getUpdates",
		"ResourceService.getPlayerAutoRefills",
		"ResourceService.getPlayerResourceBag",
		"TimeService.updateTime"
		].includes(data.requestClass + "." + data.requestMethod)) {
		Parts.allowCopyPlace = false;
	}
});

FH.proxy.addCustomHandler('QuestsUpdated', data => {
	if ($('#OwnPartBox').length > 0) {
		Parts.CalcBody();
	}
});


let Parts = {
	View: '', // partcalc or calculator
	Rankings: undefined,
	IsPreviousLevel: false,
	IsNextLevel: false,

	Level: undefined,
	SafePlaces: undefined,
	DangerPlaces: undefined,
	LeveltLG: undefined,
	Maezens: [],
	LockedMaezens: [],
	MaezenSlots: 5,

	CurrentMaezens: [],
	RemainingOwnPart: null,

	PowerLevelingStartLevel: null,
	PowerLevelingEndLevel: 300,
	PowerLevelingData: null,
	PowerLevelingKey: null,
	PowerLevelingEntityID: null,
	PowerLevelingIsOwnGB: false,
	PowerLevelingUnlockedLevel: null,
	PowerLevelingExcludedGBs: [],
	UnlockCostTypes: ['Goods', 'Coins', 'Supplies', 'Medals', 'CopperBlueprints', 'GoldBlueprints'],
	UnlockCostFactors: { Goods: 5, CopperBlueprints: 9, GoldBlueprints: 9 },

	PlaceAvailables: [],
	CopyString: null,
	CopyStrings: {},

	DefaultButtons: { copper: [80, 90, 100, 'contribution_boost'], gold: [10, 20, 'contribution_boost_gold']},

	// Settings
	CopyFormatPerGB: false,

	FirstCycle: true,
	LastPlayerID: null,
	LastEntityID: null,
	LastLevel: null,

	PlayInfoSound: null,

	ArcPerConversation: false,
	LastArcConversationID: undefined,
	LastArcTier: undefined,

	LockExistingPlaces: true,
	TrustExistingPlaces: false,

	ArcPercents: [90, 90, 90, 90, 90],
	Exts: [0, 0, 0, 0, 0],

	//Settings Copybox
	CopyOwnPlayerName: null,
	CopyPlayerName: null,
	CopyBuildingName: null,

	CopyPreP: true,
	CopySettings: {
		includePlayer: true,
		includeGB: true,
		includeFP: true,
		includeLevel: false,
		includeLevelString: false,
		includeDanger: false,
		includeGoldTier: false,
		includeOwnPart: false,
		descending: true,
		dangerPrefix: '!!!',
		dangerSuffix: '',
		goldTierMarker: '🟡',
	},

	DangerThreshold: 5,

	CopyModeAll: false,
	CopyModeAuto: true,
	CopyModeAutoUnsafe: false,
	CopyPlaces: [false, false, false, false, false],
	allowCopyPlace: false,
	UseOwnBoost: false,
	LastFavorite: false,
	FavoriteBoostKey: null,
	allowCopyPlaceSetting: true,

	Show: (view = '') => {
		if ($('#OwnPartBox').length === 0) {
			/*let spk = FH.Storage.getItem('PartsTone');

			if (spk === null) {
				FH.Storage.setItem('PartsTone', 'deactivated');
				Parts.PlayInfoSound = false;
			}
			else {
				Parts.PlayInfoSound = (spk !== 'deactivated');
			}*/

			FH.HTML.Box({
				id: 'OwnPartBox',
				title: FH.t('Boxes.OwnpartCalculator.Title'),
				auto_close: true,
				dragdrop: true,
				minimize: true,
				settings: Parts.ShowCalculatorSettings,
			    active_maps:"main",
				custom_buttons: [{class: "window-viewswitch", callback: Parts.SwitchCalculator}]
			});

			FH.HTML.AddCssFile('part-calc');

			if (FH.Main.CurrentGB.Entity !== undefined && FH.Main.CurrentGB.Rankings !== undefined) Parts.CalcBody();

			/*$('#OwnPartBox').on('click', '#PartsTone', function () {
				let disabled = $(this).hasClass('deactivated');

				FH.Storage.setItem('PartsTone', (disabled ? '' : 'deactivated'));
				Parts.PlayInfoSound = !!disabled;

				if (disabled === true) {
					$('#PartsTone').removeClass('deactivated');
				} else {
					$('#PartsTone').addClass('deactivated');
				}
			});*/

			// LockExistingPayments
			$('#OwnPartBox').on('click', '.lockexistingpayments', function () {
				let $this = $(this),
					v = $this.prop('checked');

				Parts.LockExistingPlaces = v;
				Parts.CalcBody();
			});

			// TrustExistingPayments
			$('#OwnPartBox').on('click', '.trustexistingpayments', function () {
				let $this = $(this),
					v = $this.prop('checked');

				Parts.TrustExistingPlaces = v;
				Parts.CalcBody();
			});


			// ArcPercents
			$('#OwnPartBox').on('blur', '.arc-percent-input', function () {
				let ArcPercents = [];

				$('.arc-percent-input').each(function (i) {
					let ArkBonus = parseFloat($(this).prop('readonly') ? Parts.ArcPercents[i] : $(this).val()); // locked places show the paid percentage
					if(isNaN(ArkBonus)) ArkBonus = 0;
					ArcPercents.push(ArkBonus);
				});

				Parts.ArcPercents = ArcPercents;
				if (Parts.IsCurrentFavorite()) {
					Parts.FavoriteBoostKey = Parts.GetFavoriteBoostKey();
					return Parts.CalcBody(Parts.Level);
				}
				FH.Storage.setItem(Parts.GetConversationStorageKey(), JSON.stringify(ArcPercents));
				Parts.UseOwnBoost = ArcPercents.every(x => x === Parts.GetContributionBoost());
				FH.Storage.setItem(Parts.GetConversationStorageKey() + '_OwnBoost', Parts.UseOwnBoost);

				Parts.CalcBody(Parts.Level);
			});

			$(`<span class="window-showToPay${Calculator.ReadyToOpen ? '' : ' inactive'}"></span>`).
				on('click', ()=>{Calculator.showToPay(true, true)}).
				prependTo("#OwnPartBoxButtons");

			// close the GB list with the calculator
			$('#OwnPartBox').on('click', '#OwnPartBoxclose', Calculator.CloseToPayWithCalculator);

			// Exts
			for (let i = 0; i < GreatBuildings.GreatBuildingsData.length; i++) {
				$('#OwnPartBox').on('blur', '.ext-part-input' + i, function () {
					Parts.Exts[i] = parseFloat($('.ext-part-input' + i).val());
					if (isNaN(Parts.Exts[i])) Parts.Exts[i] = 0;
					Parts.CalcBody(Parts.Level);
				});
			}

			// eine neuer globaler Arche-Satz wird gewählt
			$('#OwnPartBox').off('click', '.btn-set-arc').on('click', '.btn-set-arc', function () {
				let ArkBonus = parseFloat($(this).data('value'));
				if (ArkBonus !== ArkBonus) ArkBonus = 0; //NaN => 0

				for (let i = 0; i < Parts.MaezenSlots; i++) {
					Parts.ArcPercents[i] = ArkBonus;
					$('.arc-percent-input').eq(i).val(ArkBonus);
				}

				if (Parts.IsCurrentFavorite()) {
					Parts.FavoriteBoostKey = Parts.GetFavoriteBoostKey();
					return Parts.CalcBody(Parts.Level);
				}

				FH.Storage.setItem(Parts.GetConversationStorageKey(), JSON.stringify(Parts.ArcPercents));
				Parts.UseOwnBoost = (ArkBonus === Parts.GetContributionBoost());
				FH.Storage.setItem(Parts.GetConversationStorageKey() + '_OwnBoost', Parts.UseOwnBoost);

				Parts.CalcBody(Parts.Level);
			});

			// Next/Previous level
			$('#OwnPartBox').off('click', '.btn-set-level:not(.disabled)').on('click', '.btn-set-level:not(.disabled)', function () {
				let Level = parseFloat($(this).data('value'));
				if (isNaN(Level)) Level = 0;
				Parts.CalcBody(Level);
			});

			$('#OwnPartBox').on('click', '.button-powerleveling:not(.disabled)', function () {
				// Reset power leveling range
				Parts.PowerLevelingEntityID = FH.Main.CurrentGB.Entity.cityentity_id;
				Parts.PowerLevelingIsOwnGB = FH.Main.CurrentGB.Entity.player_id === FH.Player.ID;
				Parts.PowerLevelingUnlockedLevel = Parts.PowerLevelingIsOwnGB ? (FH.Main.CityMapData[FH.Main.CurrentGB.Entity.id]?.max_level ?? null) : null;
				Parts.PowerLevelingStartLevel = Parts.Level;
				Parts.PowerLevelingEndLevel = 471;
				Parts.ShowPowerLeveling(false);
			});

			$('#OwnPartBox').on('click', '.button-own', function () {
				let copyParts = Parts.CopyFunction($(this), 'copy');
				FH.helper.str.copyToClipboardLegacy(copyParts);
				Parts.CalcBody(Parts.Level);
				if ($('#OwnPartBox').hasClass('gbSettingsOpen')) {
					$('.OwnPartBoxBackgroundBody').fadeToggle();
					$('#OwnPartBox').toggleClass('gbSettingsOpen');
				}
			});

			$('#OwnPartBox').on('click', '.button-save-own', function () {
				let copyParts = Parts.CopyFunction($(this), 'save');
				FH.helper.str.copyToClipboardLegacy(copyParts);
				Parts.CalcBody(Parts.Level);
				if ($('#OwnPartBox').hasClass('gbSettingsOpen')) {
					$('.OwnPartBoxBackgroundBody').fadeToggle();
					$('#OwnPartBox').toggleClass('gbSettingsOpen');
				}
			});

			// Quick copy for FP values (places + remaining to level)
			$('#OwnPartBox').on('click', '.copy-fp', function (e) {
				e.preventDefault();
				e.stopPropagation();
				let $this = $(this),
					value = $this.data('copy');

				if (value === undefined || value === '' || value === '-') return;

				Parts.setDonation(value);

				//prevent double action
				$this.addClass('copied');
				setTimeout(() => $this.removeClass('copied'), 800);
			});

			// CopyBox
			$('#OwnPartBox').on('blur', '#player-name', function () {
				let PlayerName = $('#player-name').val();

				Parts.CopyOwnPlayerName = PlayerName;
				FH.Storage.setItem(Parts.GetStorageKey('CopyOwnPlayerName', null), PlayerName);

				Parts.CalcBackgroundBody();
			});

			$('#OwnPartBox').on('blur', '#build-name', function () {
				let BuildingName = $('#build-name').val();

				Parts.CopyBuildingName = BuildingName;
				FH.Storage.setItem(Parts.GetStorageKey('CopyGBName', FH.Main.CurrentGB.Entity['cityentity_id']), BuildingName);

				Parts.CalcBackgroundBody();
			});

			$('#OwnPartBox').on('blur', '#copystring', function () {
				let CopyString = $('#copystring').val();

				Parts.CopyString = CopyString;
			});

			$('#OwnPartBox').on('click', '.form-check-input', function () {
				let PlaceName = $(this).data('place');
				if (PlaceName) {
					if (PlaceName === 'all') { //all: auto deaktivieren, P1-5 aktivieren
						Parts.CopyModeAll = true;
						Parts.CopyModeAuto = false;
						Parts.CopyModeAutoUnsafe = false;
					}
					else if (PlaceName === 'auto') { //auto: all/auto-unsafe deaktivieren, P1-P5 ermitteln
						Parts.CopyModeAll = false;
						Parts.CopyModeAuto = true;
						Parts.CopyModeAutoUnsafe = false;

					}
					else if (PlaceName === 'auto-unsafe') { //auto-unsafe: all/auto deaktivieren, P1-5 ermitteln
						Parts.CopyModeAll = false;
						Parts.CopyModeAuto = false;
						Parts.CopyModeAutoUnsafe = true;

					}
					else { //P1-5: auto und all deaktivieren
						Parts.CopyModeAll = false;
						Parts.CopyModeAuto = false;
						Parts.CopyModeAutoUnsafe = false;

						Parts.CopyPlaces[PlaceName-1] = !Parts.CopyPlaces[PlaceName-1];
					}
				}

				let OptionsName = $(this).data('options');
				if (OptionsName) {
					let StorageKey;

					if (OptionsName === 'goldtier') {
						Parts.CopySettings.includeGoldTier = !Parts.CopySettings.includeGoldTier;
						StorageKey = Parts.GetStorageKey('CopyIncludeGoldTier', (Parts.CopyFormatPerGB ? FH.Main.CurrentGB.Entity['cityentity_id'] : null));
						FH.Storage.setItem(StorageKey, Parts.CopySettings.includeGoldTier);
					}
					if (OptionsName === 'danger') {
						Parts.CopySettings.includeDanger = !Parts.CopySettings.includeDanger;
						StorageKey = Parts.GetStorageKey('CopyIncludeDanger', (Parts.CopyFormatPerGB ? FH.Main.CurrentGB.Entity['cityentity_id'] : null));
						FH.Storage.setItem(StorageKey, Parts.CopySettings.includeDanger);
					}
					else if (OptionsName === 'player') {
						Parts.CopySettings.includePlayer = !Parts.CopySettings.includePlayer;
						StorageKey = Parts.GetStorageKey('CopyIncludePlayer', (Parts.CopyFormatPerGB ? FH.Main.CurrentGB.Entity['cityentity_id'] : null));
						FH.Storage.setItem(StorageKey, Parts.CopySettings.includePlayer);
					}
					else if (OptionsName === 'gb') {
						Parts.CopySettings.includeGB = !Parts.CopySettings.includeGB;
						StorageKey = Parts.GetStorageKey('CopyIncludeGB', (Parts.CopyFormatPerGB ? FH.Main.CurrentGB.Entity['cityentity_id'] : null));
						FH.Storage.setItem(StorageKey, Parts.CopySettings.includeGB);
					}
					else if (OptionsName === 'level') {
						Parts.CopySettings.includeLevel = !Parts.CopySettings.includeLevel;
						StorageKey = Parts.GetStorageKey('CopyIncludeLevel', (Parts.CopyFormatPerGB ? FH.Main.CurrentGB.Entity['cityentity_id'] : null));
						FH.Storage.setItem(StorageKey, Parts.CopySettings.includeLevel);
					}
					else if (OptionsName === 'fp') {
						Parts.CopySettings.includeFP = !Parts.CopySettings.includeFP;
						StorageKey = Parts.GetStorageKey('CopyIncludeFP', (Parts.CopyFormatPerGB ? FH.Main.CurrentGB.Entity['cityentity_id'] : null));
						FH.Storage.setItem(StorageKey, Parts.CopySettings.includeFP);
					}
					else if (OptionsName === 'descending') {
						Parts.CopySettings.descending = !Parts.CopySettings.descending;
						StorageKey = Parts.GetStorageKey('CopyDescending', (Parts.CopyFormatPerGB ? FH.Main.CurrentGB.Entity['cityentity_id'] : null));
						FH.Storage.setItem(StorageKey, Parts.CopySettings.descending);
					}
					else if (OptionsName === 'levelup') {
						Parts.CopySettings.includeLevelString = !Parts.CopySettings.includeLevelString;
						StorageKey = Parts.GetStorageKey('CopyIncludeLevelString', (Parts.CopyFormatPerGB ? FH.Main.CurrentGB.Entity['cityentity_id'] : null));
						FH.Storage.setItem(StorageKey, Parts.CopySettings.includeLevelString);
					}
					else if (OptionsName === 'ownpart') {
						Parts.CopySettings.includeOwnPart = !Parts.CopySettings.includeOwnPart;
						StorageKey = Parts.GetStorageKey('CopyIncludeOwnPart', (Parts.CopyFormatPerGB ? FH.Main.CurrentGB.Entity['cityentity_id'] : null));
						FH.Storage.setItem(StorageKey, Parts.CopySettings.includeOwnPart);
					}
					else if (OptionsName === 'prep') {
						Parts.CopyPreP = !Parts.CopyPreP;
						StorageKey = Parts.GetStorageKey('CopyPreP', (Parts.CopyFormatPerGB ? FH.Main.CurrentGB.Entity['cityentity_id'] : null));
						FH.Storage.setItem(StorageKey, Parts.CopyPreP);
					}
				}

				Parts.CalcBackgroundBody();
			});

			$('#OwnPartBox').on('blur', '.form-text-input', function () {
				let OptionsName = $(this).data('options');
				if (OptionsName) {
					let StorageKey;

					if (OptionsName === 'danger-prefix') {
						Parts.CopySettings.dangerPrefix = $(this).val();
						StorageKey = Parts.GetStorageKey('CopyDangerPrefix', (Parts.CopyFormatPerGB ? FH.Main.CurrentGB.Entity['cityentity_id'] : null));
						FH.Storage.setItem(StorageKey, Parts.CopySettings.dangerPrefix);
					}
					else if (OptionsName === 'danger-suffix') {
						Parts.CopySettings.dangerSuffix = $(this).val();
						StorageKey = Parts.GetStorageKey('CopyDangerSuffix', (Parts.CopyFormatPerGB ? FH.Main.CurrentGB.Entity['cityentity_id'] : null));
						FH.Storage.setItem(StorageKey, Parts.CopySettings.dangerSuffix);
					}
					else if (OptionsName === 'goldtier-marker') {
						Parts.CopySettings.goldTierMarker = $(this).val().trim();
						StorageKey = Parts.GetStorageKey('CopyGoldTierMarker', (Parts.CopyFormatPerGB ? FH.Main.CurrentGB.Entity['cityentity_id'] : null));
						FH.Storage.setItem(StorageKey, Parts.CopySettings.goldTierMarker);
					}
				}

				Parts.CalcBackgroundBody();
			});

			$('#OwnPartBox').on('click', '.set-favorite', function (e) {
				e.preventDefault();
				e.stopPropagation();
				$('.tooltip').remove();
				Parts.ToggleFavorite($(this).data('player-id'));
				Parts.FavoriteBoostKey = null;
				Calculator.FavoriteBonus = null;
				if ($('#gbCalc').length) Calculator.Show();
				else Parts.CalcBody(Parts.Level);
			});

			$('#OwnPartBox').on('click', '.btn-toggle-arc', function () {
				Calculator.ForderBonus = parseFloat($(this).data('value'));
				$('#costFactor').val(Calculator.ForderBonus);
				if (Parts.IsCurrentFavorite()) {
					// favorites: keep the manual value only for this GB, don't save it
					Calculator.FavoriteBonus = { Key: Parts.GetFavoriteBoostKey(), Value: Calculator.ForderBonus };
					return Calculator.Show();
				}
				let StorageKey = Calculator.GetForderBonusStorageKey();
				FH.Storage.setItem(StorageKey, Calculator.ForderBonus);
				FH.Storage.setItem(StorageKey + '_OwnBoost', Calculator.ForderBonus === Parts.GetContributionBoost());
				Calculator.Show();
			});

			$('#OwnPartBox').on('blur', '#costFactor', function () {
				Calculator.ForderBonus = parseFloat($('#costFactor').val());
				if (Parts.IsCurrentFavorite()) {
					// favorites: keep the manual value only for this GB, don't save it
					Calculator.FavoriteBonus = { Key: Parts.GetFavoriteBoostKey(), Value: Calculator.ForderBonus };
					return Calculator.Show();
				}
				let StorageKey = Calculator.GetForderBonusStorageKey();
				FH.Storage.setItem(StorageKey, Calculator.ForderBonus);
				FH.Storage.setItem(StorageKey + '_OwnBoost', Calculator.ForderBonus === Parts.GetContributionBoost());
				Calculator.Show();
			});

			$('#OwnPartBox').on('click', '#OwnPartCalcGBSettings, .icon-close', function() {
				$('.OwnPartBoxBackgroundBody').fadeToggle();
				$('#OwnPartBox').toggleClass('gbSettingsOpen');
			});

			if (FH.Main.CurrentGB.Entity !== undefined && FH.Main.CurrentGB.Rankings !== undefined) Parts.CalcBody();
		}
		else {
			FH.HTML.CloseOpenBox('OwnPartBox');
			FH.HTML.CloseOpenBox('PowerLevelingBox');
			Calculator.CloseToPayWithCalculator();
		}
	},


	CalcBody: async (NextLevel) => {
		await FH.StartUpDone;
		if (FH.Main.CurrentGB.Entity.level === NextLevel) NextLevel = 0;

		FH.Main.CurrentGB.Tier = Parts.GetShownTier(NextLevel);

		Parts.MaezenSlots = (FH.Main.CurrentGB.Tier === 'gold' || GreatBuildings.IsGoldTier(FH.Main.CurrentGB.Entity.cityentity_id, NextLevel || (Parts.IsPreviousLevel ? FH.Main.CurrentGB.FromLevel : FH.Main.CurrentGB.Entity.level))) ? 7 : 5;
		while (Parts.ArcPercents.length < Parts.MaezenSlots) Parts.ArcPercents.push(Parts.ArcPercents[0] ?? 90);
  		while (Parts.Exts.length < Parts.MaezenSlots) Parts.Exts.push(0);

		Calculator.showToPay();
			
		if (FH.Main.CurrentGB.Entity.player_id !== FH.Player.ID)  // cannot use the other view
			$('#OwnPartBox .window-viewswitch').removeClass('inactive');
		else
			$('#OwnPartBox .window-viewswitch').addClass('inactive');

		// load other calculator if selected
		let useThisCalculator = JSON.parse(FH.Storage.getItem('ShowOwnPartOnAllGBs'));
		if ((!useThisCalculator && FH.Main.CurrentGB.Entity.player_id !== FH.Player.ID && !(Parts.View === 'partcalc')) 
			|| (Parts.View === 'calculator' && FH.Main.CurrentGB.Entity.player_id !== FH.Player.ID)) {
			Calculator.Show();
			return;
		}

		let PlayerID = FH.Main.CurrentGB.Entity['player_id'],
			EntityID = FH.Main.CurrentGB.Entity['cityentity_id'],
			CityEntity = FH.Main.CityEntities[EntityID],
			EraName = GreatBuildings.GetEraName(EntityID),
			Era = Technologies.Eras[EraName];

		let Total; // Total FP of the current level

		if (NextLevel) {		
			Parts.IsPreviousLevel = false;
			Parts.IsNextLevel = true;
			Parts.Level = NextLevel;
			Total = GreatBuildings.Levels[EntityID].FPCosts[NextLevel];
		}
		else {
			Parts.IsNextLevel = false;
			Parts.Level = FH.Main.CurrentGB.Entity['level'];
			Total = parseInt(FH.Main.CurrentGB.Entity['state']['forge_points_for_level_up']);
		}

		Parts.ArcPerConversation = (FH.Storage.getItem('OwnPartArcPerConversation') === 'true');
		let IsFavorite = Parts.IsFavorite(PlayerID);
		if (Parts.FirstCycle || FH.Main.CurrentGB.Tier !== Parts.LastArcTier || IsFavorite !== Parts.LastFavorite || (Parts.ArcPerConversation && (FH.Main.OpenConversation?.id ?? null) !== Parts.LastArcConversationID)) {
			Parts.GetConversationBonus();
		}
		Parts.LastFavorite = IsFavorite;

		let PersonalBoost = Parts.GetContributionBoost();
		if (IsFavorite) {
			if (Parts.FavoriteBoostKey !== Parts.GetFavoriteBoostKey()) {
				Parts.FavoriteBoostKey = null;
				Parts.ArcPercents = Parts.ArcPercents.map(() => PersonalBoost);
			}
		}
		else if (Parts.UseOwnBoost && Parts.ArcPercents.some(x => x !== PersonalBoost)) {
			Parts.ArcPercents = Parts.ArcPercents.map(() => PersonalBoost);
			FH.Storage.setItem(Parts.GetConversationStorageKey(), JSON.stringify(Parts.ArcPercents));
		}

		// Restore Default settings
		if (Parts.FirstCycle) {
			Parts.LoadCopySettings();
		}

		if (PlayerID !== Parts.LastPlayerID || EntityID !== Parts.LastEntityID) { 
			Parts.CopyModeAuto = true;
			Parts.CopyModeAll = false;
			Parts.CopyModeAutoUnsafe = false;
		}

		if (PlayerID !== Parts.LastPlayerID || EntityID !== Parts.LastEntityID || Parts.Level !== Parts.LastLevel) {
			Parts.LockExistingPlaces = true;
			Parts.TrustExistingPlaces = false;
			for (let i = 0; i < Parts.MaezenSlots; i++) Parts.Exts[i] = 0;
			Parts.LockedMaezens = [];
			Parts.CopySettings.includeLevelString = false;
		}

		Parts.FirstCycle = false;
		Parts.LastPlayerID = PlayerID;
		Parts.LastEntityID = EntityID;
		Parts.LastLevel = Parts.Level;

		//Calculation Start
		let arcs = [],
			FPRewards = [], // FP Maezenboni pro Platz (0 basiertes Array)
			MedalRewards = [], // Medaillen Maezenboni pro Platz (0 basiertes Array)
			BPRewards = [], // Blaupause Maezenboni pro Platz (0 basiertes Array)
			BaseRewards = [], // rewards per place without boost, current level only
			ShownPercents = Parts.ArcPercents.slice(),
			h = [],
			EigenStart = 0, // Bereits eingezahlter Eigenanteil (wird ausgelesen)
			Eigens = [], // Feld aller Eigeneinzahlungen pro Platz (0 basiertes Array)
			MaezenTotal = 0, // Summe aller Fremdeinzahlungen
			EigenTotal, // Summe aller Eigenanteile
			ExtTotal = 0, // Summe aller Externen Einzahlungen
			EigenCounter = 0, // Eigenanteile Counter während Tabellenerstellung
			Rest = Total, // Verbleibende FP: Counter während Berechnung
			AlreadyPaid = 0, // paid FP (other players GBs)
			SelfPlace = -1; // own position, -1 if not in the top 5

		Parts.PlaceAvailables = Array(Parts.MaezenSlots).fill(false); // Wird auf true gesetz, wenn auf einem Platz noch eine (nicht externe) Zahlung einzuzahlen ist (wird in Spalte Einzahlen angezeigt)
		let LockedPlaces = Array(Parts.MaezenSlots).fill(false),
			LockablePlaces = Array(Parts.MaezenSlots).fill(false);
		Parts.DangerPlaces = Array(Parts.MaezenSlots).fill(0);; // Feld mit Dangerinformationen. Wenn > 0, dann die gefährdeten FP
		Parts.LeveltLG = Array(Parts.MaezenSlots).fill(false);
		Parts.Maezens = [];

		if (Parts.IsPreviousLevel) {
			Total = 0;
			for (let i = 0; i < FH.Main.CurrentGB.Rankings.length; i++) {
				let ToAdd = FH.Main.CurrentGB.Rankings[i]['forge_points'];
				if (ToAdd !== undefined) Total += ToAdd;
			}
			Rest = Total;
		}

		if (Parts.Level === undefined) {
			Parts.Level = 0;
		}

		for (let i = 0; i < Parts.MaezenSlots; i++) {
			arcs[i] = ((parseFloat(Parts.ArcPercents[i]) + 100) / 100);
		}

		// Wenn in Rankings nichts mehr steht, dann abbrechen
		if (! Parts.IsNextLevel) {
			for (let i = 0; i < FH.Main.CurrentGB.Rankings.length; i++) {
				// Owner
				let CurrentMaezen = FH.Main.CurrentGB.Rankings[i]['forge_points'];
				if (FH.Main.CurrentGB.Rankings[i]?.player?.is_self) {
					AlreadyPaid = CurrentMaezen;
				}
				if (FH.Main.CurrentGB.Rankings[i]['player'] && FH.Main.CurrentGB.Rankings[i]['player']['player_id'] === FH.Main.CurrentGB.Entity['player_id']) {
					EigenStart = CurrentMaezen;
					Rest -= EigenStart;
					continue;
				}
				// Deleted player
				else if (FH.Main.CurrentGB.Rankings[i]['rank'] === undefined || FH.Main.CurrentGB.Rankings[i]['rank'] < 0) { //undefined => Eigentümer oder gelöscher Spieler P1-5, -1 => gelöschter Spieler ab P6 abwärts
					Rest -= CurrentMaezen;
					MaezenTotal += CurrentMaezen;
					continue;
				}

				let Place = FH.Main.CurrentGB.Rankings[i]['rank'] - 1,
					MedalCount = 0;

				if (FH.Main.CurrentGB.Rankings[i]?.player?.is_self) {
					SelfPlace = Place;
				}

				Parts.Maezens[Place] = CurrentMaezen;
				if (Parts.Maezens[Place] === undefined) Parts.Maezens[Place] = 0;

				if (Place < Parts.MaezenSlots) {
					if (FH.Main.CurrentGB.Rankings[i]['reward'] !== undefined) {
						let FPCount = (FH.Main.CurrentGB.Rankings[i]['reward']['strategy_point_amount'] !== undefined ? parseInt(FH.Main.CurrentGB.Rankings[i]['reward']['strategy_point_amount']) : 0);
						if (FPCount > 0) {
							FPRewards[Place] = FH.Main.round(FPCount * arcs[Place]);
						}
						else {
							FPRewards[Place] = 1;
						}
						if (FPRewards[Place] === undefined) FPRewards[Place] = 0;

						// Medals
						MedalCount = (FH.Main.CurrentGB.Rankings[i]['reward']['resources'] !== undefined ? parseInt(FH.Main.CurrentGB.Rankings[i]['reward']['resources']['medals']) : 0);
						MedalRewards[Place] = FH.Main.round(MedalCount * arcs[Place]);
						if (MedalRewards[Place] === undefined) MedalRewards[Place] = 0;

						// Blueprints
						let BlueprintCount = Parts.GetBlueprintReward(FH.Main.CurrentGB.Rankings[i]['reward']);
						BPRewards[Place] = FH.Main.round(BlueprintCount * arcs[Place]);
						if (BPRewards[Place] === undefined) BPRewards[Place] = 0;

						if (!Parts.IsPreviousLevel) BaseRewards[Place] = { FP: FPCount, Medals: MedalCount, BPs: BlueprintCount };
					}
					else {
						FPRewards[Place] = 0;
						MedalRewards[Place] = 0;
						BPRewards[Place] = 0;
					}
				}
			}

			// Previous level and spot not taken? => Fill with zero
			for (let i = Parts.Maezens.length; i < Parts.MaezenSlots; i++) {
				Parts.Maezens[i] = 0;
				FPRewards[i] = 0;
				MedalRewards[i] = 0;
				BPRewards[i] = 0;
			}
		}
		else {
			Parts.Maezens = Array(Parts.MaezenSlots).fill(0);
			FPRewards = GreatBuildings.GetLevelMaezen(FH.Main.CurrentGB.Entity.cityentity_id, Parts.Level, Parts.ArcPercents);
			MedalRewards = Array(Parts.MaezenSlots).fill(0);
			BPRewards = Array(Parts.MaezenSlots).fill(0);
		}

		for (let i = 0; i < Parts.Exts.length; i++) {
			if (Parts.Exts[i] > 0) {
				Parts.Maezens[Parts.Maezens.length] = Parts.Exts[i];
			}
		}

		Parts.Maezens.sort(function (a, b) { return b - a });

		for (let i = 0; i < Parts.Maezens.length; i++) {
			if(Parts.Maezens[i] === 0) {
				Parts.Maezens.length = Math.max(i, Parts.MaezenSlots);
				break;
			}

			ExtTotal += Parts.Maezens[i];
		}

		Rest -= ExtTotal;

		let LockedMaezens = Parts.LockedMaezens[Parts.GetLockKey()] ?? [];

		for (let i = 0; i < Parts.MaezenSlots; i++) {
			let Paid = Parts.Maezens[i],
				Base = BaseRewards[i];

			// place looks open because less than the expected boost was paid
			// example: base reward 1000 + boost 40% = 1400. contributions from 1000-1399 can be locked
			if (FPRewards[i] > Paid && Rest > Paid && Base?.FP > 0 && Paid >= Base.FP) {
				LockablePlaces[i] = true;

				if (LockedMaezens.includes(i)) {
					// calculate contribution boost that fits the payment
					// example: (1350 / 1000 - 1) * 1000 / 10 = 35,0
					let Percent = Math.round((Paid / Base.FP - 1) * 1000) / 10;

					// the payment itself is the expected payment, makes the place counts as taken
					FPRewards[i] = Paid;

					// use calculated boost for other stuff aswell
					arcs[i] = (Percent + 100) / 100;
					MedalRewards[i] = FH.Main.round(Base.Medals * arcs[i]);
					BPRewards[i] = FH.Main.round(Base.BPs * arcs[i]);
					ShownPercents[i] = Percent;
					LockedPlaces[i] = true;
				}
			}

			// enough was paid or place cannot be overtaken
			if (FPRewards[i] <= Parts.Maezens[i] || Rest <= Parts.Maezens[i]) {
				if (Parts.LockExistingPlaces) { // Bestehende Einzahlung absichern
					let NextMaezen = Parts.Maezens[i + 1] !== undefined ? Parts.Maezens[i + 1] : 0;
					Eigens[i] = Math.ceil(Rest + (Parts.TrustExistingPlaces ? 0 : NextMaezen) - Parts.Maezens[i]);
					Eigens[i] = Math.max(Eigens[i], 0);
					Rest -= Eigens[i];
				}
				else {
					Eigens[i] = 0;
				}
				continue;
			}

			Eigens[i] = Math.ceil(Rest + (Parts.TrustExistingPlaces ? 0 : Parts.Maezens[i]) - 2 * FPRewards[i]);
			if (Eigens[i] < 0) {
				if (Parts.TrustExistingPlaces) Eigens[i] = (Math.min(Eigens[i] + Parts.Maezens[i], 0));
				Parts.DangerPlaces[i] = Math.floor(0 - Eigens[i]/2);
				Eigens[i] = 0;
			}

			for (let j = Parts.Maezens.length - 1; j >= i; j--) {
				if (Parts.Maezens[j] > 0) {
					Parts.Maezens[j + 1] = Parts.Maezens[j];
				}
			}
			Parts.Maezens[i] = FPRewards[i];

			// expected payment would level the GB
			if (Parts.Maezens[i] >= Rest) {
				Parts.LeveltLG[i] = true;
				if (Parts.DangerPlaces[i] > 0)
					Parts.DangerPlaces[i] -= Parts.Maezens[i] - Rest;
				Parts.Maezens[i] = Rest;
			}
			Parts.PlaceAvailables[i] = true;

			MaezenTotal += Parts.Maezens[i];
			Rest -= Eigens[i] + Parts.Maezens[i];
		}

		if(Rest>0) Eigens[Parts.MaezenSlots] = Rest;

		EigenTotal = EigenStart;
		for (let i = 0; i < Eigens.length; i++) {
			EigenTotal += Eigens[i];
		}

		for (let i = FPRewards.length; i < Parts.Maezens; i++)
			FPRewards[i] = 0;

		for (let i = MedalRewards.length; i < Parts.Maezens; i++)
			MedalRewards[i] = 0;

		for (let i = BPRewards.length; i < Parts.Maezens; i++)
			BPRewards[i] = 0;

		let PlayerName = (PlayerID === FH.Player.ID) ? FH.Player.Name : FH.Players.Dict[PlayerID]['PlayerName'];
		
		for (let i = 0; i < Parts.MaezenSlots; i++) {
			Parts.CurrentMaezens[i] = Parts.Maezens[i] | 0;
		}
		Parts.RemainingOwnPart = EigenTotal - EigenStart;

		Parts.SafePlaces = [];
		for (let i = 0; i < Parts.MaezenSlots; i++) {
			if (Eigens[i] > 0) break;
				
			if (Parts.PlaceAvailables[i]) 
				Parts.SafePlaces.push(i);
		}
		
        // Level is locked
		if (PlayerID === FH.Player.ID && FH.Main.CityMapData[FH.Main.CurrentGB.Entity.id]?.level === FH.Main.CityMapData[FH.Main.CurrentGB.Entity.id]?.max_level) {
			h.push('<div class="lg-not-possible" data-text="'+FH.t('Boxes.Calculator.LGNotOpen')+'"></div>');
		}

		let Tier = FH.Main.CurrentGB.Tier;
		let haslevelingData = Parts.CanPowerLevel(FH.Main.CurrentGB.Entity.cityentity_id) ? '' : 'disabled'; 

		h.push(`<div id="gbCosts" class="gbTier-${Tier}">`);

		h.push(`<div class="dark-bg header text-center p5">
			<div class="flex gap" style="justify-content:space-between;align-items:center;margin-bottom:5px;">
			${PlayerID === FH.Player.ID ? 
				'<a class="player-portrait" href="'+FH.Main.GetPlayerLinkURL(PlayerID)+'" target="_blank"><img height="30" src="'+srcLinks.GetPortrait(FH.Player.Avatar)+'" /><svg xmlns="http://www.w3.org/2000/svg" width="22pt" height="22pt" viewBox="0 0 22 22"><g><path id="fham-external-link-icon" d="M 13 0 L 13 2 L 18.5625 2 L 6.28125 14.28125 L 7.722656 15.722656 L 20 3.4375 L 20 9 L 22 9 L 22 0 Z M 0 4 L 0 22 L 18 22 L 18 9 L 16 11 L 16 20 L 2 20 L 2 6 L 11 6 L 13 4 Z M 0 4 "></path></g></svg></a>' : ``
			}
			<div class="lb-info">
			<h1>${CityEntity['name']}</h1>`);

			h.push(`<div class="gbLevels">`);
			if (Parts.IsPreviousLevel) {
				let Level = GreatBuildings.GetLevel(EntityID, Total);
				if (Level) 
					h.push((Level-1) + ' &rarr; ' + (Level));
				else // Level unknown
					h.push(FH.t('Boxes.OwnpartCalculator.OldLevel'));
			}
			else {
				if (Parts.IsNextLevel) 
					h.push(`<button class="btn btn-set-level" data-value="${(Parts.Level - 1)}">&#9204;</button> `);

				h.push(Parts.Level + ' &rarr; ' + (parseInt(Parts.Level) + 1));

				if (GreatBuildings.Levels[FH.Main.CurrentGB.Entity.cityentity_id]?.FPCosts[Parts.Level + 1]) 
					h.push(` <button class="btn btn-set-level ${(haslevelingData)}" data-value="${(Parts.Level + 1)}">&#9205;</button>`);
			}
			h.push('</div>');

			if (PlayerName) {
				h.push(`<span class="player-name ${PlayerID === FH.Player.ID ? 'isSelf' : ''}">
				<span class="activity activity_${FH.Players.Dict[PlayerID]['Activity']}"></span> ${FH.Main.GetPlayerLink(PlayerID, PlayerName)} ${Parts.GetFavoriteButton(PlayerID)}`);
				if (FH.Players.Dict[PlayerID].ClanName !== undefined) {
					h.push(`<br> <span class="text-smaller">${FH.Main.GetGuildLink(FH.Players.Dict[PlayerID].ClanId, FH.Players.Dict[PlayerID].ClanName)}</span>`);
				}
				h.push(`</span>`);
			}
		h.push(`</div></div>`)

		h.push('<span class="btn-group">');
		// different arc bonus-buttons
		let investmentSteps = Parts.GetContributionFactors(Tier === 'gold' ? 'gold' : 'copper');
		investmentSteps.forEach(bonus => {
			h.push(`<button class="btn btn-mid btn-set-arc${(Parts.ArcPercents[0] === bonus ? ' btn-active' : '')}${(bonus === Parts.GetContributionBoost(Tier) ? ' arkBonus' : '')}" data-value="${bonus}">${bonus}%</button>`);
		});

		h.push('</span>');
		h.push('</div>');
		
		let medalsEnabled = (FH.Storage.getItem('OwnPartShowMedals') ?? 'true') === 'true';
		let printsEnabled = (FH.Storage.getItem('OwnPartShowBP') ?? 'true') === 'true';
		let minView = (FH.Storage.getItem('OwnPartMinView') ?? 'false') === 'true';
		let showTotal = (FH.Storage.getItem('OwnPartTotals') ?? 'false') === 'true';

		h.push(`<table id="OwnPartTable" class="foe-table text-smaller slim">
			<thead>
			<tr>
				<th></th>
				<th class="text-center"><span class="forgepoints" title="${FH.HTML.Tooltip(FH.t('Boxes.OwnpartCalculator.Deposit'))}"></th>
				<th class="text-center"><span class="forgepointsDone" title="${FH.t('Boxes.OwnpartCalculator.Done')}"></span></th>`);
					if (printsEnabled) h.push(`<th class="text-center" style="width:31px"><span class="blueprint" title="${FH.HTML.Tooltip(FH.t('Boxes.OwnpartCalculator.BPs'))}"></span></th>`);
					if (medalsEnabled) h.push(`<th class="text-center"><span class="medal" title="${FH.HTML.Tooltip(FH.t('Boxes.OwnpartCalculator.Meds'))}"></span></th>`);
					if (!minView) h.push(`<th class="text-center"><span class="forgepoints" title="${FH.t('Boxes.OwnpartCalculator.Ext')}"></span></th>`);
					if (!minView) h.push(`<th class="text-center"><span class="arcBonus" title="${FH.t('Boxes.OwnpartCalculator.Arc')}"></span></th>`);
			h.push(`</tr>
			</thead>
			
			<tbody>`);
		let IncludeStart = FH.Storage.getItem('OwnPartIncludeStart') != 'false';
		let opt = (platz, gesamt)=>{
			let ret = `<strong class="${PlayerID==FH.Player.ID ? "copy-fp clickable":""}" data-copy="${platz}">${FH.HTML.Format(platz)}</strong>`;
			if (showTotal && gesamt > platz) {
				ret += ` <small class="${IncludeStart || PlayerID!=FH.Player.ID ? "":"copy-fp clickable"}" data-copy="${gesamt}">(=${FH.HTML.Format(gesamt)})</small>`;
			}
			return ret;
		}

		for (let i = 0; i < Parts.MaezenSlots; i++) {
			EigenCounter += Eigens[i];

			// owner contributions
			if (i === 0 && EigenStart > 0) {
				if (IncludeStart) EigenCounter += EigenStart;
				h.push('<tr>');
				let OwnPartStartText = (Eigens[i] > 0 ? opt(Eigens[i], EigenCounter): '-');
				h.push('<td class="text-smaller">' + FH.t('Boxes.OwnpartCalculator.OwnPart') + '</td>');
				h.push('<td class="text-center ' + (PlayerID === FH.Player.ID ? 'success' : 'highlighted-text') + '"><span class="' + (PlayerID === FH.Player.ID ? 'success' : '') + '">' + OwnPartStartText + '</span></td>');
				h.push('<td class="text-center paidFP"><b>' + FH.HTML.Format(EigenStart) + '</b></td>');
				let restColspan = 0 + (printsEnabled ? 1 : 0) + (medalsEnabled ? 1 : 0) + (!minView ? 2 : 0);
				if (restColspan > 0)
					h.push('<td colspan="' + restColspan + '"></td>');
				h.push('</tr>');
			}
			else {
				if (Eigens[i] > 0) {
					h.push('<tr>');
					let OwnPartText = opt(Eigens[i], EigenCounter);
					h.push('<td class="text-smaller">' + FH.t('Boxes.OwnpartCalculator.OwnPart') + '</td>');
					h.push('<td class="text-center ' + (PlayerID === FH.Player.ID ? 'success' : 'highlighted-text') + '">' + OwnPartText + '</td>');
					let restColspan = 1 + (printsEnabled ? 1 : 0) + (medalsEnabled ? 1 : 0) + (!minView ? 2 : 0);
					h.push('<td colspan="' + restColspan + '"></td>');
					h.push('</tr>');
				}
			}

			// other players contributions
			let ownSpot = (SelfPlace === i && FH.Main.CurrentGB.Entity?.player_id !== FH.Player.ID);
			h.push(`<tr ${ownSpot? `class="bg-blue"` : ``}>
				<td ${LockedPlaces[i] ? `class="lockedPlace clickable" onClick="Parts.reRank(${i})"` : (LockablePlaces[i] ? `class="notTaken lockablePlace clickable" onClick="Parts.reRank(${i})"` : '')}><b>` + (i+1) + '</b></td>');

			if (Parts.PlaceAvailables[i]) {
				let copyvalue = Parts.Maezens[i];
				if (AlreadyPaid && PlayerID !== FH.Player.ID)
					copyvalue = Math.max(Parts.Maezens[i]-AlreadyPaid, 0);

				h.push('<td class="text-center">' + 
					'<strong class="' + (PlayerID === FH.Player.ID ? '' : 'success' + (Parts.Maezens[i] > 0 ? ' copy-fp clickable' : '')) + '" ' + 
						'data-copy="' + (copyvalue > 0 ? copyvalue : '') + '">' + 
							(Parts.Maezens[i] > 0 ? FH.HTML.Format(Parts.Maezens[i]) : '-') + 
						'</strong >' + 
					'</td>');
				
				if (Parts.LeveltLG[i]) {
					h.push(`<td class="text-center"><strong class="error">${FH.t("Boxes.OwnpartCalculator.levelt")}</strong></td>`);
				}
				else if (Parts.DangerPlaces[i] > Parts.DangerThreshold) {
					h.push(`<td class="text-center"><strong class="error">${FH.t("Boxes.OwnpartCalculator.danger")} (${FH.HTML.Format(Parts.DangerPlaces[i])}FP)</strong></td>`);
				}
				else {
					h.push('<td class="text-center">-</td>');
				}
			}
			else {
				h.push('<td class="text-center">-</td>');
				let MaezenString = Parts.Maezens[i] > 0 ? FH.HTML.Format(Parts.Maezens[i]) : '-';
				let MaezenDiff = Parts.Maezens[i] - FPRewards[i];
				let MaezenDiffString = '';
				if (Parts.Maezens[i] > 0) {
					if (MaezenDiff > 0) {
						MaezenDiffString = ' <small class="success">(+' + FH.HTML.Format(MaezenDiff) + ')</small>';
					}
					else if (MaezenDiff < 0) {
						MaezenDiffString = ' <small class="error">(' + FH.HTML.Format(MaezenDiff) + ')</small>';
					}
				}

				h.push('<td class="text-center paidFP"><b>' + MaezenString + MaezenDiffString + '</b></td>');
			}

			if (printsEnabled) h.push('<td class="text-center">' + FH.HTML.Format(BPRewards[i]) + '</td>');
			if (medalsEnabled) h.push('<td class="text-center">' + FH.HTML.Format(MedalRewards[i]) + '</td>');
			if (!minView) h.push('<td class="text-center"><input min="0" step="1" type="number" class="ext-part-input' + i + '" value="' + Parts.Exts[i] + '"></td>');
			if (!minView) h.push('<td class="text-center"><input type="number" class="arc-percent-input' + (LockedPlaces[i] ? ' locked" readonly' : '"') + ' step="0.1" min="12" max="200" value="' + ShownPercents[i] + '"></td>');

			h.push('</tr>');
		}

		let MaezenRest = 0;
		for (let i = Parts.MaezenSlots; i < Parts.Maezens.length; i++) {
			MaezenRest += Parts.Maezens[i];
		}

		// any contribution over last place
		if (MaezenRest > 0) {
			h.push('<tr>');
			h.push('<td class="text-smaller">6' + (Parts.Maezens.length > 6 ? ('-' + Parts.Maezens.length) : '') + '</td>');
			h.push('<td class="text-center">-</td>');
			h.push('<td class="text-center"><strong class="info">' + FH.HTML.Format(MaezenRest) + '</strong></td>');
			let restColspan = 0 + (printsEnabled ? 1 : 0) + (medalsEnabled ? 1 : 0) + (!minView ? 2 : 0);
			if (restColspan > 0)
				h.push('<td colspan="' + restColspan + '"></td>');
			h.push('</tr>');
		}

		// rest to pay for the owner
		if (Eigens[Parts.MaezenSlots] > 0) {
			EigenCounter += Eigens[Parts.MaezenSlots];
			h.push('<tr>');
			let OwnPartRestText = opt(Eigens[Parts.MaezenSlots], EigenCounter);
			h.push('<td class="text-smaller">' + FH.t('Boxes.OwnpartCalculator.OwnPart') + '</td>');
			h.push('<td class="text-center ' + (PlayerID === FH.Player.ID ? 'success' : 'highlighted-text') + '">' + OwnPartRestText + '</td>');
			let restColspan = 1 + (printsEnabled ? 1 : 0) + (medalsEnabled ? 1 : 0) + (!minView ? 2 : 0);
			h.push('<td colspan="' + restColspan + '"></td>');
			h.push('</tr>');
		}

		h.push('</tbody>');
		h.push('</table>');

		
		h.push('<div class="dark-bg text-smaller2" style="padding: 0 5px 5px">');

		h.push(`<div class="text-center">
			${FH.t('Boxes.OwnpartCalculator.ExistingPayments')}: 
			<label for="lockexistingpayments"><input id="lockexistingpayments" class="lockexistingpayments game-cursor" ${(Parts.LockExistingPlaces ? 'checked' : '')} type="checkbox">${FH.t('Boxes.OwnpartCalculator.Lock')}</label>
			<label for="trustexistingpayments"><input id="trustexistingpayments" class="trustexistingpayments game-cursor" ${(Parts.TrustExistingPlaces ? 'checked' : '')} type="checkbox"> ${FH.t('Boxes.OwnpartCalculator.Trust')}</label>
			</div>
			
			<div class="flex between" style="padding:3px 0;">
				<div>
					${FH.t('Boxes.OwnpartCalculator.PatronPart')}: <strong class="${(PlayerID === FH.Player.ID ? '' : 'success')}">${FH.HTML.Format(MaezenTotal + ExtTotal)}</strong>
				</div>
				<div class="text-right">
				${FH.t('Boxes.OwnpartCalculator.OwnPart')}: `);
				if (EigenStart > 0)
					h.push(`<strong title="${FH.t('Boxes.OwnpartCalculator.OwnPartRemaining')}" data-copy="${(EigenTotal - EigenStart)}" class="clickable copy-fp ${(PlayerID === FH.Player.ID ? 'success' : '')}">${FH.HTML.Format(EigenTotal - EigenStart)}</strong> / `);
				h.push(`<strong data-copy="${(EigenTotal)}" class="clickable copy-fp ${(PlayerID === FH.Player.ID ? 'success' : '')}">${FH.HTML.Format(EigenTotal)}</strong>
			</div>
			</div>`);

		Parts.CalcBackgroundBody();

		// How much is still needed to level up?
		if (Parts.IsPreviousLevel === false) {
			let rest;
			if (Parts.IsNextLevel) 
				rest = Total;
			else 
				rest = FH.Main.CurrentGB.Entity['state']['forge_points_for_level_up'] - FH.Main.CurrentGB.Rankings.reduce((acc,entry)=>acc+(entry?.forge_points|0),0);
			
			h.push(`<div class="text-center d-flex">
				<em>${FH.t('Boxes.OwnpartCalculator.LGTotalFP')}: `);
				if (rest !== Total)
					h.push(`<span id="up-to-level-up" class="copy-fp clickable" data-copy="${rest}" title="${FH.t('Boxes.Calculator.Up2LevelUp')}"> ${FH.HTML.Format(rest)}</span> / `);
				h.push(`<span class="highlighted-text">${FH.HTML.Format(Total)}</span></em>
			</div>`);

			// nur zeigen wenn relevant
			h.push(Calculator.GetRecurringQuestsLine(Parts.PlayInfoSound));
			
			h.push('<div class="bottom-buttons text-center">');
			h.push('<div class="flex">');
			h.push('<span id="OwnPartCalcGBSettings" class="fh-icon-settings"></span>'); 
			h.push('<div class="btn-group">');
			if (Parts.SafePlaces.length > 0 || Parts.CopyModeAll) { //Copy bzw. Note Button nur einblenden wenn zumindest ein Platz safe ist
				h.push('<span class="btn btn-slim button-own">' + FH.t('Boxes.OwnpartCalculator.CopyValues') + '</span>');
				if (FH.Main.CurrentGB.Entity['player_id'] === FH.Player.ID) h.push('<span class="btn btn-slim button-save-own">' + FH.t('Boxes.OwnpartCalculator.Note') + '</span>');
			}
			else {
				h.push(FH.t('Boxes.OwnpartCalculator.NoPlaceSafe'));
			}
			h.push('</div></div>');

			h.push(`<div class="btn-group">
				<span class="btn btn-slim button-powerleveling ${haslevelingData}">${FH.t('Boxes.OwnpartCalculator.PowerLeveling')}</span>
				</div>`);
			h.push('</div>');
			h.push('</div>');
			h.push('</div>');

			let SaveCopyLength = Object.keys(Parts.CopyStrings).length;
			if (SaveCopyLength > 0) {
				let GBList = "",
					Keys = Object.keys(Parts.CopyStrings);

				for (let i = 0; i < Keys.length; i++) {
					GBList += FH.Main.CityEntities[Keys[i]]['name'];
					if (i < Keys.length - 1) GBList += ', ';
				}
				
				h.push('<div class="text-center dark-bg d-flex" style="padding:5px 0;"><em style="max-width:350px"><strong>' + FH.helper.str.Replacer(FH.t('Boxes.OwnpartCalculator.GBsNoted'), { 'GBCount': SaveCopyLength }) + ':</strong> ' + GBList + '</em></div>');
			}
		}

		$('#OwnPartBoxBody').html(h.join(''));

		if ($('#PowerLevelingBox').length > 0 && Parts.GetPowerLevelingKey() !== Parts.PowerLevelingKey) {
			Parts.CalcBodyPowerLeveling();
		}
	},


	SwitchCalculator: () => {
		if ($('#gbCosts').length > 0 && FH.Main.CurrentGB.Entity.player_id !== FH.Player.ID) { // is PartCalc, so show the other one
			$('#OwnPartBox .window-viewswitch').removeClass('inactive');
			Parts.View = 'calculator';
			Parts.CalcBody();
			return;
		}
		else if ($('#gbCosts').length > 0 && FH.Main.CurrentGB.Entity.player_id === FH.Player.ID) {
			$('#OwnPartBox .window-viewswitch').addClass('inactive');
		}
		Parts.View = 'partcalc';
		Parts.CalcBody();
	},

	reRank: (n) => {
		let Key = Parts.GetLockKey();
		let Locked = Parts.LockedMaezens[Key] ?? [];
		Parts.LockedMaezens[Key] = Locked.includes(n) ? Locked.filter(x => x !== n) : [...Locked, n];
		Parts.CalcBody(Parts.Level);
	},


	/**
	 * Data for the Copy buttons
	 */
	CalcBackgroundBody: () => {
		let h = [],
			$OwnPartBox = $('#OwnPartBox'),
			EntityID = FH.Main.CurrentGB.Entity['cityentity_id'];
		$OwnPartBox.find('.OwnPartBoxBackgroundBody').remove();

		let isOpen = false;
		if($('#OwnPartBox').hasClass('gbSettingsOpen')) 
			isOpen = true;

		Parts.CopyBuildingName = Parts.GetCopyBuildingName(EntityID);

		if (FH.Storage.getItem(Parts.GetStorageKey('CopyFormatPerGB', null)) === 'true') {
			let gbID = FH.Main.CurrentGB.Entity['cityentity_id'];
			let ls = key => FH.Storage.getItem(Parts.GetStorageKey(key, gbID));

			Parts.CopySettings.includeGoldTier = (ls('CopyIncludeGoldTier') ?? 'false') === 'true';
			Parts.CopySettings.goldTierMarker = ls('CopyGoldTierMarker') ?? '🟡';
			Parts.CopySettings.includeDanger = (ls('CopyIncludeDanger') ?? 'false') === 'true';
			Parts.CopySettings.includePlayer = (ls('CopyIncludePlayer') ?? 'true') === 'true';
			Parts.CopySettings.includeGB = (ls('CopyIncludeGB') ?? 'true') === 'true';
			Parts.CopySettings.includeLevel = (ls('CopyIncludeLevel') ?? 'true') === 'true';
			Parts.CopySettings.includeFP = (ls('CopyIncludeFP') ?? 'true') === 'true';
			Parts.CopySettings.includeOwnPart = (ls('CopyIncludeOwnPart') ?? 'false') === 'true';
			Parts.CopyPreP = (ls('CopyPreP') ?? 'true') === 'true';
			Parts.CopySettings.descending = (ls('CopyDescending') ?? 'true') === 'true';
			Parts.CopySettings.dangerPrefix = ls('CopyDangerPrefix') ?? '!!!';
			Parts.CopySettings.dangerSuffix = ls('CopyDangerSuffix') ?? '';
		}

		if (Parts.CopyModeAll) {
			for (let i = 0; i < Parts.MaezenSlots; i++) {
				Parts.CopyPlaces[i] = true;
			}
		}
		else if (Parts.CopyModeAuto) {
			for (let i = 0; i < Parts.MaezenSlots; i++) {
				Parts.CopyPlaces[i] = (Parts.SafePlaces.includes(i));
			}
		}
		else if (Parts.CopyModeAutoUnsafe) {
			for (let i = 0; i < Parts.MaezenSlots; i++) {
				Parts.CopyPlaces[i] = (Parts.PlaceAvailables[i]);
			}
		}

		let PlayerID = FH.Main.CurrentGB.Entity['player_id'];

		Parts.CopyPlayerName = (PlayerID === FH.Player.ID ? Parts.CopyOwnPlayerName : FH.Players.Dict[PlayerID]['PlayerName']);

		h.push('<span class="icon-close"></span>');
		h.push('<section class="p5">');
		h.push('<strong>' + FH.t('Boxes.OwnpartCalculator.Preview') + '</strong><br>');
		Parts.CopyString = Parts.GetCopyString();
		h.push('<input type="text" id="copystring" value="' + Parts.CopyString + '">');
		
		h.push('</section>');

		h.push('<section class="p2">');
		if (PlayerID === FH.Player.ID) {
			h.push('<div class="flex between"><span>' + FH.t('Boxes.OwnpartCalculator.PlayerName') + ':</span><input type="text" id="player-name" value="' + Parts.CopyPlayerName + '"></div>');
		}
		else {
			h.push('<div><span>' + FH.t('Boxes.OwnpartCalculator.PlayerName') + ':</span>' + Parts.CopyPlayerName + '</div>');
		}
		h.push('<div class="flex between"><span>' + FH.t('Boxes.OwnpartCalculator.BuildingName') + ':</span><input type="text" id="build-name" value="' + (Parts.CopyBuildingName) + '"></div>');
		h.push('</section>');

		h.push('<section class="p2">');
		h.push('<strong>' + FH.t('Boxes.OwnpartCalculator.IncludeData') + '</strong>');
		let Options = '<div class="checkboxes">' +
			'<label class="form-check-label game-cursor" for="options-player"><input type="checkbox" class="form-check-input" id="options-player" data-options="player" ' + (Parts.CopySettings.includePlayer ? 'checked' : '') + '> <span>' + FH.t('Boxes.OwnpartCalculator.OptionsPlayer') + '</span></label>' +
			'<label class="form-check-label game-cursor" for="options-gb"><input type="checkbox" class="form-check-input" id="options-gb" data-options="gb" ' + (Parts.CopySettings.includeGB ? 'checked' : '') + '> <span>' + FH.t('Boxes.OwnpartCalculator.OptionsGB') + '</span></label>' +
			'<label class="form-check-label game-cursor" for="options-level"><input type="checkbox" class="form-check-input" id="options-level" data-options="level" ' + (Parts.CopySettings.includeLevel ? 'checked' : '') + '> <span>' + FH.t('Boxes.OwnpartCalculator.OptionsLevel') + '</span></label>' +
			'<label class="form-check-label game-cursor" for="options-fp"><input type="checkbox" class="form-check-input" id="options-fp" data-options="fp" ' + (Parts.CopySettings.includeFP ? 'checked' : '') + '> <span>' + FH.t('Boxes.OwnpartCalculator.OptionsFP') + '</span></label>' +
			'<label class="form-check-label game-cursor" for="options-descending"><input type="checkbox" class="form-check-input" id="options-descending" data-options="descending" ' + (Parts.CopySettings.descending ? 'checked' : '') + '> <span>' + FH.t('Boxes.OwnpartCalculator.OptionsDescending') + '</span></label>' +
			'<label class="form-check-label game-cursor" for="options-levelup"><input type="checkbox" class="form-check-input" id="options-levelup" data-options="levelup" ' + (Parts.CopySettings.includeLevelString ? 'checked' : '') + '> <span>' + FH.t('Boxes.OwnpartCalculator.OptionsLevelUp') + '</span></label>' +
			'<label class="form-check-label game-cursor" for="options-ownpart"><input type="checkbox" class="form-check-input" id="options-ownpart" data-options="ownpart" ' + (Parts.CopySettings.includeOwnPart ? 'checked' : '') + '> <span>' + FH.t('Boxes.OwnpartCalculator.OptionsOwnPart') + '</span></label>' +
			'<label class="form-check-label game-cursor" for="options-prep"><input type="checkbox" class="form-check-input" id="options-prep" data-options="prep" ' + (Parts.CopyPreP ? 'checked' : '') + '> <span>P(xx)</span></label>' +
			'<label class="form-check-label game-cursor" for="options-goldtier"><input type="checkbox" class="form-check-input" id="options-goldtier" data-options="goldtier" ' + (Parts.CopySettings.includeGoldTier ? 'checked' : '') + '> <span>' + FH.t('Boxes.OwnpartCalculator.OptionsGoldTier') + '</span></label>' +
			'<label class="form-check-label game-cursor" for="options-danger"><input type="checkbox" class="form-check-input" id="options-danger" data-options="danger" ' + (Parts.CopySettings.includeDanger ? 'checked' : '') + '> <span>' + FH.t('Boxes.OwnpartCalculator.OptionsDanger') + '</span></label>' +
			'</div>';

		h.push(Options)

		if (Parts.CopySettings.includeGoldTier) {
			h.push('<strong>' + FH.t('Boxes.OwnpartCalculator.OptionsGoldTier') + '</strong>' +
				'<div><span>' + FH.t('Boxes.OwnpartCalculator.OptionsGoldTierMarker') + ':</span><input type="text" class="form-text-input" id="options-goldtier-marker" data-options="goldtier-marker" value="' + FH.HTML.escapeHtml(Parts.CopySettings.goldTierMarker) + '"></div>');
		}

		if (Parts.CopySettings.includeDanger) {
			let DangerOptions = '<strong>' + FH.t('Boxes.OwnpartCalculator.OptionsDanger') + '</strong>' +
			'<div><span>' + FH.t('Boxes.OwnpartCalculator.OptionsDangerPrefix') + ':</span><input type="text" class="form-text-input" id="options-danger-prefix" data-options="danger-prefix" value="' + Parts.CopySettings.dangerPrefix + '"></div>' +
			'<div><span>' + FH.t('Boxes.OwnpartCalculator.OptionsDangerSuffix') + ':</span><input type="text" class="form-text-input" id="options-danger-suffix" data-options="danger-suffix" value="' + Parts.CopySettings.dangerSuffix + '"></div>';

			h.push(DangerOptions);
		}
		h.push('</section><section class="p2">');
		h.push('<strong>' + FH.t('Boxes.OwnpartCalculator.Places') + '</strong>');

		let cb = '<div class="checkboxes">';
			for (let p = 1; p <= Parts.MaezenSlots; p++) {
				cb += `<label class="form-check-label game-cursor" for="chain-p${p}"><input type="checkbox" class="form-check-input" id="chain-p${p}" data-place="${p}" ${Parts.CopyPlaces[p-1] ? 'checked' : ''}> <span>${p}</span></label>`;
			}
		cb += '<label class="form-check-label game-cursor" for="chain-all"><input type="checkbox" class="form-check-input" id="chain-all" data-place="all" ' + (Parts.CopyModeAll ? 'checked' : '') + '> <span>' + FH.t('Boxes.OwnpartCalculator.All') + '</span></label>' +
			'<label class="form-check-label game-cursor" for="chain-auto"><input type="checkbox" class="form-check-input" id="chain-auto" data-place="auto" ' + (Parts.CopyModeAuto ? 'checked' : '') + '> <span>' + FH.t('Boxes.OwnpartCalculator.Auto') + '</span></label>' +
			'<label class="form-check-label game-cursor" for="chain-auto-unsafe"><input type="checkbox" class="form-check-input" id="chain-auto-unsafe" data-place="auto-unsafe" ' + (Parts.CopyModeAutoUnsafe ? 'checked' : '') + '> <span>' + FH.t('Boxes.OwnpartCalculator.AutoWithUnsafe') + '</span></label>' +
		'</div>';

		h.push(cb);
		h.push('</section>')
		h.push('<div class="btn-outer text-center" style="margin-top: 10px">');
		h.push('<span class="btn btn-mid button-own">' + FH.t('Boxes.OwnpartCalculator.CopyValues') + '</span> ');
		if (FH.Main.CurrentGB.Entity['player_id'] === FH.Player.ID) 
			h.push('<span class="btn btn-mid button-save-own">' + FH.t('Boxes.OwnpartCalculator.Note') + '</span>'); 
		h.push('</div>');

		$OwnPartBox.append( $('<div class="OwnPartBoxBackgroundBody settingsbox-wrapper" />').append(h.join('')) );
		if (isOpen)
			$('.OwnPartBoxBackgroundBody').show();
	},


	GetStorageKey: (SettingName, EntityID) => {
		if (EntityID) {
			return 'OwnPart_' + SettingName + '_' + EntityID + '_' + FH.Player.ID;
		}
		else {
			return 'OwnPart_' + SettingName + '_' + FH.Player.ID;
		}
	},


	/** Saved own player name and copy format */
	LoadCopySettings: () => {
		let SavedCopyOwnPlayerName = FH.Storage.getItem(Parts.GetStorageKey('CopyOwnPlayerName', null));
		if (SavedCopyOwnPlayerName !== null) {
			Parts.CopyOwnPlayerName = SavedCopyOwnPlayerName
		}
		else {
			Parts.CopyOwnPlayerName = FH.Player.Name;
		}

		Parts.CopyFormatPerGB = (FH.Storage.getItem(Parts.GetStorageKey('CopyFormatPerGB', null)) === 'true');
		if (!Parts.CopyFormatPerGB) {
			let SavedCopyIncludeGoldTier = FH.Storage.getItem(Parts.GetStorageKey('CopyIncludeGoldTier', null));
			if (SavedCopyIncludeGoldTier !== null) Parts.CopySettings.includeGoldTier = (SavedCopyIncludeGoldTier === 'true');

			let SavedCopyGoldTierMarker = FH.Storage.getItem(Parts.GetStorageKey('CopyGoldTierMarker', null));
			if (SavedCopyGoldTierMarker !== null) Parts.CopySettings.goldTierMarker = SavedCopyGoldTierMarker;

			let SavedCopyIncludeDanger = FH.Storage.getItem(Parts.GetStorageKey('CopyIncludeDanger', null));
			if (SavedCopyIncludeDanger !== null) Parts.CopySettings.includeDanger = (SavedCopyIncludeDanger === 'true');

			let SavedCopyDangerPrefix = FH.Storage.getItem(Parts.GetStorageKey('CopyDangerPrefix', null));
			if (SavedCopyDangerPrefix !== null) Parts.CopySettings.dangerPrefix = SavedCopyDangerPrefix;

			let SavedCopyDangerSuffix = FH.Storage.getItem(Parts.GetStorageKey('CopyDangerSuffix', null));
			if (SavedCopyDangerSuffix !== null) Parts.CopySettings.dangerSuffix = SavedCopyDangerSuffix;

			let SavedCopyIncludePlayer = FH.Storage.getItem(Parts.GetStorageKey('CopyIncludePlayer', null));
			if (SavedCopyIncludePlayer !== null) Parts.CopySettings.includePlayer = (SavedCopyIncludePlayer === 'true');

			let SavedCopyIncludeGB = FH.Storage.getItem(Parts.GetStorageKey('CopyIncludeGB', null));
			if (SavedCopyIncludeGB !== null) Parts.CopySettings.includeGB = (SavedCopyIncludeGB === 'true');

			let SavedCopyIncludeLevel = FH.Storage.getItem(Parts.GetStorageKey('CopyIncludeLevel', null));
			if (SavedCopyIncludeLevel !== null) Parts.CopySettings.includeLevel = (SavedCopyIncludeLevel === 'true');

			let SavedCopyIncludeFP = FH.Storage.getItem(Parts.GetStorageKey('CopyIncludeFP', null));
			if (SavedCopyIncludeFP !== null) Parts.CopySettings.includeFP = (SavedCopyIncludeFP === 'true');

			let SavedCopyIncludeOwnPart = FH.Storage.getItem(Parts.GetStorageKey('CopyIncludeOwnPart', null));
			if (SavedCopyIncludeOwnPart !== null) Parts.CopySettings.includeOwnPart = (SavedCopyIncludeOwnPart === 'true');

			let SavedCopyPreP = FH.Storage.getItem(Parts.GetStorageKey('CopyPreP', null));
			if (SavedCopyPreP !== null) Parts.CopyPreP = (SavedCopyPreP === 'true');

			let SavedCopyDescending = FH.Storage.getItem(Parts.GetStorageKey('CopyDescending', null));
			if (SavedCopyDescending !== null) Parts.CopySettings.descending = (SavedCopyDescending === 'true');
		}
	},


	GetCopyBuildingName: (EntityID) => {
		return FH.Storage.getItem(Parts.GetStorageKey('CopyGBName', EntityID)) ?? FH.Main.CityEntities[EntityID]['name'];
	},


	GetArcStorageKey: () => {
		return Parts.GetStorageKey('ArcPercents', null) + (FH.Main.CurrentGB.Tier === 'gold' ? '_gold' : '');
	},


	GetConversationStorageKey: () => {
		let Key = Parts.GetArcStorageKey();
		if (Parts.ArcPerConversation && FH.Main.OpenConversation) Key += '_' + FH.Main.OpenConversation.id;
		return Key;
	},


	CanPowerLevel: (EntityID) => {
		return !!GreatBuildings.Levels[EntityID] && !Parts.PowerLevelingExcludedGBs.includes(EntityID);
	},

	GetFavorites: () => {
		let Saved = JSON.parse(FH.Storage.getItem('CalculatorFavoritePlayers'));
		return Array.isArray(Saved) ? Saved : [];
	},

	IsFavorite: (PlayerID) => {
		PlayerID = parseInt(PlayerID);
		return PlayerID !== FH.Player.ID && Parts.GetFavorites().includes(PlayerID);
	},

	IsCurrentFavorite: () => Parts.IsFavorite(FH.Main.CurrentGB.Entity?.player_id),

	GetFavoriteBoostKey: () => FH.Main.CurrentGB.Entity?.player_id + '_' + FH.Main.CurrentGB.Entity?.id,

	GetLockKey: () => Parts.GetFavoriteBoostKey() + '_' + Parts.Level,

	ToggleFavorite: (PlayerID) => {
		PlayerID = parseInt(PlayerID);
		let Favorites = Parts.GetFavorites();
		if (Favorites.includes(PlayerID)) Favorites = Favorites.filter(x => x !== PlayerID);
		else Favorites.push(PlayerID);
		FH.Storage.setItem('CalculatorFavoritePlayers', JSON.stringify(Favorites));
	},

	GetFavoriteButton: (PlayerID) => {
		if (parseInt(PlayerID) === FH.Player.ID) return '';
		let IsFavorite = Parts.IsFavorite(PlayerID);
		return `<span class="set-favorite game-cursor${IsFavorite ? ' active' : ''}" data-player-id="${PlayerID}" title="${FH.t(IsFavorite ? 'Boxes.Calculator.RemoveFavorite' : 'Boxes.Calculator.AddFavorite')}">${IsFavorite ? '★' : '☆'}</span>`;
	},

	GetShownTier: (NextLevel) => {
		let GB = FH.Main.CurrentGB;
		if (NextLevel) return (GreatBuildings.IsGoldTier(GB.Entity.cityentity_id, NextLevel) && NextLevel > 100) ? 'gold' : 'copper';
		return (GB.Entity.tier === 'gold' && GB.FromLevel > 100) ? 'gold' : 'copper';
	},


	GetContributionBoost: (Tier = FH.Main.CurrentGB.Tier) => {
		return Tier === 'gold' ? Boosts.Sums.contribution_boost_gold : Boosts.Sums.contribution_boost;
	},


	GetBlueprintReward: (Reward, Tier = FH.Main.CurrentGB.Tier) => {
		let BPTier = Tier === 'gold' ? 'gold' : 'copper';
		return Reward?.blueprintRewards?.find(BP => BP.tier?.value === BPTier)?.amount || 0;
	},


	GetContributionFactors: (Tier) => {
		let Stored = FH.Storage.getItem(Tier === 'gold' ? 'CustomPartCalcGoldButtons' : 'CustomPartCalcButtons'),
			Steps = Parts.GetButtonValues(Stored, Tier).map(Bonus =>
				(Bonus === 'contribution_boost_gold' || Bonus === 'contribution_boost' || Bonus === 'ark') ? Parts.GetContributionBoost(Tier) : Bonus);

		Steps = Steps.filter((Item, Index) => Steps.indexOf(Item) === Index);
		return Steps.sort((a, b) => a - b);
	},


	GetPowerLevelingBoost: (Tier) => {
		let Saved = FH.Storage.getItem('PowerLevelingArc_' + Tier);
		if (Saved === null) Saved = Tier === 'gold' ? 'own' : '90';
		return Saved === 'own' ? Parts.GetContributionBoost(Tier) : (parseFloat(Saved) || 0);
	},


	SetPowerLevelingBoost: (Tier, Bonus) => {
		FH.Storage.setItem('PowerLevelingArc_' + Tier, Bonus === Parts.GetContributionBoost(Tier) ? 'own' : String(Bonus));
	},


	GetConversationBonus: () => {
		let Saved = null,
			SavedKey = null;
		if (Parts.ArcPerConversation && FH.Main.OpenConversation) {
			SavedKey = Parts.GetConversationStorageKey();
			Saved = FH.Storage.getItem(SavedKey);
		}
		if (Saved === null) {
			SavedKey = Parts.GetArcStorageKey();
			Saved = FH.Storage.getItem(SavedKey);
		}
		if (Saved !== null) {
			Parts.ArcPercents = JSON.parse(Saved);
			Parts.UseOwnBoost = (FH.Storage.getItem(SavedKey + '_OwnBoost') === 'true');
		}
		else {
			// nothing saved for this tier yet: copper defaults to 90%, gold to the own gold boost
			Parts.UseOwnBoost = (FH.Main.CurrentGB.Tier === 'gold');
			Parts.ArcPercents = [];
		}
		while (Parts.ArcPercents.length < Parts.MaezenSlots) Parts.ArcPercents.push(Parts.ArcPercents[0] ?? 90);

		Parts.LastArcConversationID = FH.Main.OpenConversation?.id ?? null;
		Parts.LastArcTier = FH.Main.CurrentGB.Tier;
	},


	GetCopyString: () => {
		return Parts.GetCopyStringEx(Parts.CopyPlaces, Parts.Maezens, Parts.Level, Parts.RemainingOwnPart, Parts.CopyModeAll, Parts.CopyModeAuto, Parts.CopyModeAutoUnsafe, Parts.DangerPlaces, Parts.LeveltLG, FH.Main.CurrentGB.Tier, Parts.MaezenSlots);
	},


	GetCopyStringEx: (Places, Maezens, Level, OwnPart, PlaceAll, PlaceAuto, PlaceAutoUnsafe, DangerPlaces, LeveltLG, Tier, Slots = Parts.MaezenSlots, BuildingName = Parts.CopyBuildingName, PlayerName = Parts.CopyPlayerName) => {
		let Ret = [];

		if (Parts.CopySettings.includeDanger && Parts.CopySettings.dangerPrefix !== '' && (DangerPlaces.find(e => e > Parts.DangerThreshold) || LeveltLG.find(e => e))) Ret.push(Parts.CopySettings.dangerPrefix);

		if (Parts.CopySettings.includePlayer) Ret.push(PlayerName);

		if (Parts.CopySettings.includeGoldTier && Tier === 'gold' && Parts.CopySettings.goldTierMarker) Ret.push(Parts.CopySettings.goldTierMarker);

		if (Parts.CopySettings.includeGB) Ret.push(BuildingName);

		if (Parts.CopySettings.includeLevelString) Ret.push(FH.t('Boxes.OwnpartCalculator.OptionsLevelUp'));

		if (Parts.CopySettings.includeLevel) Ret.push(Level + '→' + (Level + 1));

		let NoPlacesSelected = true;
		for (let i = 0; i < Slots; i++) {
			if (Places[i]) NoPlacesSelected = false;
		}

		if (!NoPlacesSelected) {
			for (let i = 0; i < Slots; i++) {
				let Place = (Parts.CopySettings.descending ? Slots - i - 1 : i);

				if (!Places[Place]) continue;
				if (PlaceAll && Maezens[Place] === 0) continue;
				
				if (Parts.CopySettings.includeFP) {
					Ret.push((Parts.CopyPreP ? 'P' : '') + (Place + 1) + '(' + Maezens[Place] + ')');
				}
				else {
					Ret.push((Parts.CopyPreP ? 'P' : '') + (Place + 1));
				}

				if (Parts.CopySettings.includeDanger && Parts.CopySettings.dangerSuffix !== '' && (DangerPlaces[Place] > Parts.DangerThreshold || LeveltLG[Place])) Ret.push(Parts.CopySettings.dangerSuffix);
			}
		}
		else if (PlaceAuto) {
			Ret.push(FH.t('Boxes.OwnpartCalculator.NoPlaceSafe'));
		}
		else if (PlaceAutoUnsafe) {
			Ret.push(FH.t('Boxes.OwnpartCalculator.NoPlaceAvailable'));
		}
		
		if (Parts.CopySettings.includeOwnPart) Ret.push(FH.t('Boxes.OwnpartCalculator.OwnPartShort') + '(' + OwnPart + ')');

		return Ret.join(' ');
	},


	/**
	 * Note or copy
	 */
	CopyFunction: (Event, Action) => {
		let CopyString = $('#copystring').val();
	
		$(Event).removeClass('btn-green');

		$('.OwnPartBoxBackgroundBody').fadeToggle();
		$('#OwnPartBox').toggleClass('gbSettingsOpen');

		Parts.CopyStrings[FH.Main.CurrentGB.Entity['cityentity_id']] = CopyString;

		let Copy = "";
		let Keys = Object.keys(Parts.CopyStrings);
		for (let i = 0; i < Keys.length; i++) {
			let Key = Keys[i];
			Copy += Parts.CopyStrings[Key];
			if (i < Keys.length) Copy += '\n';
		}

		if (Action === 'copy') {
			Parts.CopyStrings = {}; // delete list
		}

		return Copy;
	},


	ShowPowerLeveling: (event) => {
		Parts.BuildBoxPowerLeveling(event);
	},


	BuildBoxPowerLeveling: (event) => {
		if ($('#PowerLevelingBox').length === 0) {
			FH.HTML.Box({
				'id': 'PowerLevelingBox',
				'title': FH.t('Boxes.PowerLeveling.Title'),
				'auto_close': true,
				'dragdrop': true,
				'minimize': true,
				'resize': true,
				// tooltips are bound to the document the box lives in => rebind when it moves
				'popout': {
					onPopout: () => Parts.InitPowerLevelingTooltips(),
					onDock: () => Parts.InitPowerLevelingTooltips(),
				},
			    active_maps:"main",
			});

			const box = $('#PowerLevelingBox');

			box.on('click', '.btn-pl-arc', function () {
				let Bonus = parseFloat($(this).data('value'));
				if (isNaN(Bonus)) Bonus = 0;
				Parts.SetPowerLevelingBoost($(this).data('tier'), Bonus);
				Parts.CalcBodyPowerLeveling();
			});

			// Events on the `startLevel` input field
			box.on('blur', '#startLevel', function () {
				Parts.PowerLevelingStartLevel = parseFloat($(this).val());
				Parts.UpdateTableBodyPowerLeveling();
			});
			box.on('keydown', '#startLevel', function (e) {
				const key = e.key;
				const input = e.target;
				if (key === "ArrowUp") {
					Parts.PowerLevelingStartLevel = Number.parseInt(input.value) + 1;
					Parts.UpdateTableBodyPowerLeveling();
					e.preventDefault();
				} else if (key === "ArrowDown") {
					Parts.PowerLevelingStartLevel = Number.parseInt(input.value) - 1;
					Parts.UpdateTableBodyPowerLeveling();
					e.preventDefault();
				} else if (key === "Enter") {
					Parts.PowerLevelingStartLevel = Number.parseInt(input.value);
					Parts.UpdateTableBodyPowerLeveling();
				}
			});

			// Events on the `endLevel` input field
			box.on('blur', '#endLevel', function () {
				Parts.PowerLevelingEndLevel = parseFloat($(this).val());
				Parts.UpdateTableBodyPowerLeveling();
				//Parts.CalcBodyPowerLeveling();
			});
			box.on('keydown', '#endLevel', function (e) {
				const key = e.key;
				const input = e.target;
				if (key === "ArrowUp") {
					Parts.PowerLevelingEndLevel = Number.parseInt(input.value) + 1;
					Parts.UpdateTableBodyPowerLeveling();
					e.preventDefault();
				} else if (key === "ArrowDown") {
					Parts.PowerLevelingEndLevel = Number.parseInt(input.value) - 1;
					Parts.UpdateTableBodyPowerLeveling();
					e.preventDefault();
				} else if (key === "Enter") {
					Parts.PowerLevelingEndLevel = Number.parseInt(input.value);
					Parts.UpdateTableBodyPowerLeveling();
				}
			});

			// Event on the "Copy values" button in each row
			box.on('click', '.button-powerlevel-copy', function () {
				let gb_level = $(this).parent().data('level');

				let EntityID = Parts.PowerLevelingData.EntityID,
					RowPlaces = Parts.PowerLevelingData.Places[gb_level],
					Slots = RowPlaces.length,
					Tier = GreatBuildings.IsGoldTier(EntityID, gb_level) ? 'gold' : 'copper';

				if (Parts.FirstCycle) Parts.LoadCopySettings(); // calculator was not opened yet

				let CopyParts = Parts.GetCopyStringEx(Array(Slots).fill(true), RowPlaces, gb_level, Parts.PowerLevelingData.EigenNettos[gb_level], true, false, false, Array(Slots).fill(0), Array(Slots).fill(false), Tier, Slots, Parts.GetCopyBuildingName(EntityID), Parts.PowerLevelingIsOwnGB ? Parts.CopyOwnPlayerName : Parts.CopyPlayerName);
				FH.helper.str.copyToClipboardLegacy(CopyParts);
			});

			// add row with unlock costs from start level to selected level
			box.on('click', '.button-powerlevel-unlockcosts', function () {
				let $Row = $(this).closest('tr'),
					$Next = $Row.next('.pl-unlock-row'),
					Stock = FH.RessourceStock || {},
					Compare = Parts.PowerLevelingIsOwnGB,
					GoodsList = [],
					o = [];

				if ($Next.length) {
					$Next.remove();
					$(this).removeClass('btn-active');
					return;
				}

				let gb_level = $(this).parent().data('level'),
					{ EntityID, UnlockStartLevel } = Parts.PowerLevelingData,
					{ UnlockSums } = Parts.CalcUnlockCosts(UnlockStartLevel, gb_level + 1, EntityID),
					Blueprints;

				if (Compare) { // last known blueprints, see Investment
					try { Blueprints = JSON.parse(FH.Storage.getItem('GreatBuildingsBlueprints.' + (FH.Player?.ID || 'unknown')))?.buildings?.[EntityID]; } catch (e) { }
				}

				o.push(`<tr class="pl-unlock-row dark-bg"><td colspan="${$Row.children().length}">
					<div class="flex"><b>${FH.t('Boxes.PowerLeveling.UnlockCosts')} ${UnlockStartLevel} → ${(gb_level + 1)}:</b>`);
					

				for (let Type of Parts.UnlockCostTypes) {
					let Sum = UnlockSums[Type];
					if (!Sum || Type === 'Goods') continue;

					let StockKey = Parts.UnlockStockKeys[Type],
						Title = FH.t('Boxes.PowerLeveling.Unlock.' + Type) + ': ' + FH.HTML.Format(Sum.Amount),
						Pieces = Blueprints?.[Parts.UnlockBlueprintTiers[Type]],
						Have = Compare && StockKey ? (Stock[StockKey] || 0) : undefined;

					if (Pieces) {
						// levels unlocked since the blueprints were recorded already used up some of them
						let Used = Parts.CalcUnlockCosts(Blueprints.max_level, UnlockStartLevel, EntityID).UnlockSums[Type]?.Base || 0;
						// surplus of one piece can't replace another one => count each piece only up to the needed sets
						Have = Pieces.reduce((Total, Amount) => Total + Math.min(Math.max(Amount - Used, 0), Sum.Base), 0);
					}

					o.push(Parts.GetUnlockStockCostHTML(Parts.GetUnlockCostIcon(Type), Title, Sum.Amount, Have, !!StockKey));
				}
				o.push(`</div><div>`);

				if (UnlockSums.Goods) {
					for (let Good of Parts.GetEraGoods(EntityID)) {
						let GoodStock = Compare ? (Stock[Good.id] || 0) : undefined,
							Missing = UnlockSums.Goods.Base - (GoodStock || 0);

						o.push(Parts.GetUnlockStockCostHTML(Parts.GetUnlockCostIcon(Good.id), Good.name, UnlockSums.Goods.Base, GoodStock));
						if (Missing > 0) GoodsList.push(FH.HTML.Format(Missing) + ' ' + Good.name);
					}
				}
				if (GoodsList.length) {
					o.push(`<span class="btn btn-slim button-powerlevel-copygoods">${FH.t('Boxes.PowerLeveling.' + (Compare ? 'CopyMissingGoods' : 'CopyGoods'))}</span>`);
				}
				o.push('</div></td></tr>');
				$(this).addClass('btn-active');
				$Row.after(o.join(''));
				$Row.next('.pl-unlock-row').find('.button-powerlevel-copygoods').data('goods', GoodsList.join('\n'));
			});

			// copy missing goods (other player: all goods) of unlock costs
			box.on('click', '.button-powerlevel-copygoods', function () {
				FH.helper.str.copyToClipboardLegacy($(this).data('goods'));
			});
		}
		else if (!event) {
			FH.HTML.CloseOpenBox('PowerLevelingBox');
			return;
		}
		Parts.CalcBodyPowerLeveling();
	},


	CalcBodyPowerLevelingData: () => {
		let EntityID = Parts.PowerLevelingEntityID,
			CityEntity = FH.Main.CityEntities[EntityID],
			LevelData = GreatBuildings.Levels[EntityID],
			StartLevel = Parts.PowerLevelingStartLevel,
			EndLevel = (LevelData ? Math.min(Parts.PowerLevelingEndLevel, LevelData.FPCosts.length) : 0);

		StartLevel = StartLevel < 0 ? 0 : StartLevel;
		EndLevel = EndLevel <= 0 ? 1 : EndLevel;

		// StartLevel must be a smaller number than EndLevel
		StartLevel = StartLevel >= EndLevel ? EndLevel - 1 : StartLevel;

		let Totals = [],
			Places = [],			
			EigenBruttos = [],
			HasDoubleCollection = false,
			DoubleCollections = [],
			EigenNettos = [];

		let OwnPartSum = 0,
			BoostCopper = Parts.GetPowerLevelingBoost('copper'),
			BoostGold = Parts.GetPowerLevelingBoost('gold'),
			FPGreatBuilding = LevelData.FPProductions ? undefined : GreatBuildings.GreatBuildingsData.find(obj => (obj.ID === EntityID && obj.FPProductions));

		for (let i = StartLevel; i < EndLevel; i++) {
			// How many FPs are needed in total to level the GB
			Totals[i] = LevelData.FPCosts[i];

			// How many FPs are needed for each spot (also for the current level, so the calculator boost has no effect)
			let Arc = (GreatBuildings.IsGoldTier(EntityID, i) && i > 100) ? BoostGold : BoostCopper;
			Places[i] = GreatBuildings.GetLevelMaezen(EntityID, i, Arc);
			EigenBruttos[i] = Places[i].reduce((Rest, Place) => Rest - Place, Totals[i]);

			if (LevelData.FPProductions) {
				HasDoubleCollection = true;
				DoubleCollections[i] = LevelData.FPProductions[i];
			}
			else if (FPGreatBuilding && !['X_FutureEra_Landmark1','X_AllAge_Expedition'].includes(EntityID)) { //FP produzierende LGs ohne Arche
				HasDoubleCollection = true;
				if (i < FPGreatBuilding.FPProductions.length) {
					DoubleCollections[i] = FPGreatBuilding.FPProductions[i];
				}
				else {
					DoubleCollections[i] = FH.Main.round(FPGreatBuilding.FPProductions[9] * (i + 1) / 10);
				}
			}
			else {
				HasDoubleCollection = false;
				DoubleCollections[i] = 0;
			}

			EigenNettos[i] = EigenBruttos[i] - DoubleCollections[i];
			OwnPartSum += EigenNettos[i];
		}

		const { HasUnlockCosts, UnlockCosts, UnlockSums } = Parts.CalcUnlockCosts(StartLevel, EndLevel, EntityID);

		return {
			EntityID,
			UnlockStartLevel: Parts.PowerLevelingUnlockedLevel ?? StartLevel,
			HasDoubleCollection,
			HasGoldLevels: LevelData.FPCosts.length > 200,
			BoostCopper,
			BoostGold,
			HasUnlockCosts,
			UnlockCosts,
			UnlockSums,
			SpotCount: (LevelData.FPCosts.length > 200 && EndLevel > 100) ? 7 : 5,
			Places,
			CityEntity,
			OwnPartSum,
			StartLevel,
			EndLevel,
			EigenBruttos,
			DoubleCollections,
			EigenNettos
		};
	},


	CalcUnlockCosts: (StartLevel, EndLevel, EntityID) => {
		let LevelData = GreatBuildings.Levels[EntityID],
			UnlockCosts = [],
			UnlockSums = {},
			HasUnlockCosts = !!LevelData?.UnlockCosts;

		if (HasUnlockCosts) {
			for (let i = StartLevel; i < EndLevel; i++) {
				UnlockCosts[i] = [];
				for (let Type of Parts.UnlockCostTypes) {
					let Base = LevelData.UnlockCosts[Type]?.[i] || 0;
					if (!Base) continue;
					let Amount = Base * (Parts.UnlockCostFactors[Type] || 1);
					UnlockCosts[i].push({ Type, Base, Amount });
					UnlockSums[Type] = UnlockSums[Type] || { Base: 0, Amount: 0 };
					UnlockSums[Type].Base += Base;
					UnlockSums[Type].Amount += Amount;
				}
			}
		}

		return { HasUnlockCosts, UnlockCosts, UnlockSums };
	},


	CalcTableBodyPowerLeveling: (h) => {
		const {
			EntityID,
			UnlockStartLevel,
			HasDoubleCollection,
			SpotCount,
			Places,
			StartLevel,
			EndLevel,
			EigenBruttos,
			DoubleCollections,
			EigenNettos,
			HasUnlockCosts,
			UnlockCosts
		} = Parts.PowerLevelingData;

		let OwnPartCumulative = 0,
			TargetLevels = GreatBuildings.Levels[EntityID]?.TargetLevels || [];

		for (let i = StartLevel; i < EndLevel; i++) {
			OwnPartCumulative += EigenNettos[i];
			h.push(TargetLevels.includes(i + 1) ? '<tr class="bg-blue">' : '<tr>');
			let UnlockTT = HasUnlockCosts && UnlockCosts[i]?.length ? Parts.GetUnlockTooltipHTML(UnlockCosts[i]) : '';
			h.push('<td class="bright' + (UnlockTT ? ' pl-unlock-tooltip' : '') + '" style="white-space:nowrap"' + (UnlockTT ? ' data-original-title="' + FH.HTML.Tooltip(UnlockTT) + '"' : '') + '>' + i + ' → ' + (i + 1) + '</td>');
			for (let s = 0; s < SpotCount; s++) {
				let Classes = [s % 2 === 1 ? 'text-light' : '', s === SpotCount - 1 ? 'last-spot' : ''].join(' ').trim();
				h.push('<td class="' + Classes + '">');
				if (Places[i][s] !== undefined) h.push('<span class="hidden-text"> - #' + (s + 1) + ' (</span>' + FH.HTML.Format(Places[i][s]) + '<span class="hidden-text">)</span>');
				h.push('</td>');
			}
			if (HasDoubleCollection) {
				h.push('<td class="success no-select"><strong>' + FH.HTML.Format(EigenBruttos[i]) + '</strong></td>');
				h.push('<td class="no-select">' + FH.HTML.Format(FH.Main.round(DoubleCollections[i])) + '</td>');
			}
			let CumulativeTT = StartLevel+' → '+ (i + 1) +': '+ FH.HTML.Format(FH.Main.round(OwnPartCumulative));
			h.push(`<td><strong class="info no-select pl-cumulative-tooltip" data-original-title="${CumulativeTT}">${FH.HTML.Format(FH.Main.round(EigenNettos[i]))}</strong></td>
			<td data-level="${i}"><span class="hidden-text">${i}</span><span class="btn btn-slim button-powerlevel-copy">${FH.t('Boxes.PowerLeveling.CopyValues')}</span>${HasUnlockCosts && i >= UnlockStartLevel ? `<span class="btn btn-slim button-powerlevel-unlockcosts">${FH.t('Boxes.PowerLeveling.UnlockCosts')}</span>` : ''}</td>
			</tr>`);
		}
	},


	UpdateTableBodyPowerLeveling: () => {
		const tableBody = document.getElementById('PowerLevelingBoxTableBody');
		// nothing changed (e.g. Enter followed by blur) => keep the table
		if (tableBody && Parts.GetPowerLevelingKey() !== Parts.PowerLevelingKey) {
			Parts.PowerLevelingData = Parts.CalcBodyPowerLevelingData();
			const h = [];
			
			Parts.CalcTableBodyPowerLeveling(h);

			tableBody.innerHTML = h.join('');

			// Startlevel
			const startLevel = (document.getElementById('startLevel'));
			if (startLevel.value != '' + Parts.PowerLevelingData.StartLevel) {
				startLevel.value = '' + Parts.PowerLevelingData.StartLevel;
			}
			Parts.PowerLevelingStartLevel = Parts.PowerLevelingData.StartLevel;

			// EndLevel
			const endLevel = (document.getElementById('endLevel'));
			if (endLevel.value != '' + Parts.PowerLevelingData.EndLevel) {
				endLevel.value = '' + Parts.PowerLevelingData.EndLevel;
			}
			Parts.PowerLevelingEndLevel = Parts.PowerLevelingData.EndLevel;

			const ownPartSum = (document.getElementById('PowerLevelingBoxOwnPartSum'));
			ownPartSum.innerText = FH.HTML.Format(FH.Main.round(Parts.PowerLevelingData.OwnPartSum));

			// Spot count (5/7) and unlock cost sums depend on the range => refresh head and sums too
			const tableHead = document.getElementById('PowerLevelingBoxTableHead');
			if (tableHead) {
				const th = [];
				Parts.CalcTableHeadPowerLeveling(th);
				tableHead.innerHTML = th.join('');
			}

			const unlockSum = document.getElementById('PowerLevelingBoxUnlockSum');
			if (unlockSum) {
				unlockSum.innerHTML = Parts.GetUnlockSumHTML(Parts.PowerLevelingData.UnlockSums);
			}

			// the delegated tooltip on the tbody stays bound, only remove one that belonged to a replaced row
			FH.HTML.clearTooltips();
			Parts.PowerLevelingKey = Parts.GetPowerLevelingKey();
		}
	},


	/** Everything the power leveling table depends on. The calculator boosts and the live contributions are not part of it. */
	GetPowerLevelingKey: () => {
		return [
			Parts.PowerLevelingEntityID,
			Parts.PowerLevelingStartLevel,
			Parts.PowerLevelingEndLevel,
			Parts.GetPowerLevelingBoost('copper'),
			Parts.GetPowerLevelingBoost('gold')
		].join('|');
	},


	CalcTableHeadPowerLeveling: (h) => {
		const {
			HasDoubleCollection,
			SpotCount
		} = Parts.PowerLevelingData;

		h.push('<tr>');
		h.push('<th>' + FH.t('Boxes.PowerLeveling.Level') + '</th>');
		for (let s = 1; s <= SpotCount; s++) {
			h.push('<th' + (s === SpotCount ? ' class="last-spot"' : '') + '>' + FH.t('Boxes.PowerLeveling.P' + s) + '</th>');
		}
		if (HasDoubleCollection) {
			h.push('<th class="no-select">' + FH.t('Boxes.PowerLeveling.OwnPartBrutto') + '</th>');
			h.push('<th class="no-select">' + FH.t('Boxes.PowerLeveling.DoubleCollection') + '</th>');
		}
		h.push('<th class="no-select">' + FH.t('Boxes.PowerLeveling.OwnPartNetto') + '</th>');
		h.push('<th></th>');
		h.push('</tr>');
	},


	GetUnlockCostIcon: (Type) => {
		if (FH.Goods.Data?.[Type]) return '<span class="unlock-icon game-icon">' + srcLinks.icons(Type) + '</span>';
		if (Type === 'Coins') return '<span class="unlock-icon game-icon">' + srcLinks.icons('money') + '</span>';
		if (Type === 'Supplies') return '<span class="unlock-icon game-icon">' + srcLinks.icons('supplies') + '</span>';
		return '<span class="unlock-icon ' + Type + '"></span>';
	},


	GetUnlockTooltipHTML: (Costs) => {
		let t = ['<div class="pl-unlock-tt"><strong>' + FH.t('Boxes.PowerLeveling.UnlockCosts') + '</strong>'];
		for (let Cost of Costs) {
			let Amount = FH.HTML.Format(Cost.Type in Parts.UnlockCostFactors ? Cost.Base : Cost.Amount);
			t.push('<div class="pl-unlock-line">' + Parts.GetUnlockCostIcon(Cost.Type) + FH.helper.str.Replacer(FH.t('Boxes.PowerLeveling.UnlockTT.' + Cost.Type), { amount: Amount }) + '</div>');
		}
		t.push('</div>');
		return t.join('');
	},


	InitPowerLevelingTooltips: () => {
		FH.HTML.clearTooltips();
		let $body = $('#PowerLevelingBoxTableBody');
		if (!$body.length) return;
		if ($body.data('tooltip')) $body.tooltip('destroy');
		$body.tooltip({selector: '[data-original-title]', html: true, container: FH.HTML.tooltipHost($body)});
	},


	GetUnlockSumHTML: (Sums) => {
		let Types = Parts.UnlockCostTypes.filter(Type => Sums[Type]);
		if (!Types.length) return '-';

		return Types.map(Type => {
			let { Base, Amount } = Sums[Type],
				Title = FH.t('Boxes.PowerLeveling.Unlock.' + Type) + ': ' + FH.HTML.Format(Amount);

			if (Type === 'Goods') {
				Title += ' (' + FH.helper.str.Replacer(FH.t('Boxes.PowerLeveling.Unlock.GoodsTT'), { amount: FH.HTML.Format(Base) }) + ')';
			}
			else if (Type === 'CopperBlueprints' || Type === 'GoldBlueprints') {
				Title += ' (' + FH.helper.str.Replacer(FH.t('Boxes.PowerLeveling.Unlock.SetsTT'), { sets: FH.HTML.Format(Base) }) + ')';
			}

			return '<span class="unlock-cost" title="' + Title + '">' + Parts.GetUnlockCostIcon(Type) + FH.HTML.Format(Amount) + '</span>';
		}).join(' ');
	},

	GetUnlockStockCostHTML: (IconHTML, Title, Need, Stock, ShortNumber = false) => {
		let Missing = Stock === undefined ? 0 : Need - Stock,
			NeedText = ShortNumber && Need > 1000000 ? FH.HTML.FormatNumberShort(Need) : FH.HTML.Format(Need),
			Text = NeedText + (Missing > 0 ? '<span class="text-danger">(−' + FH.HTML.Format(Missing) + ')</span>' : '');

		return '<span class="unlock-cost" title="' + Title + '">' + IconHTML + Text + '</span>';
	},

	UnlockStockKeys: { Coins: 'money', Supplies: 'supplies', Medals: 'medals' },
	UnlockBlueprintTiers: { CopperBlueprints: 'copper', GoldBlueprints: 'gold' },


	GetEraGoods: (EntityID) => {
		let Era = EntityID === 'X_AllAge_EasterBonus4' ? 'BronzeAge' : GreatBuildings.GetEraName(EntityID); // Observatory has no era, but needs bronze age goods
		return Object.values(FH.Goods.Data || {})
			.filter(Good => Good.era === Era && Good.abilities?.goodsProduceable !== undefined)
			.sort((a, b) => a.id.localeCompare(b.id));
	},


	CalcBodyPowerLeveling: () => {
		Parts.PowerLevelingData = Parts.CalcBodyPowerLevelingData();

		const {
			HasUnlockCosts,
			UnlockSums,
			CityEntity,
			OwnPartSum,
			StartLevel,
			EndLevel,
			HasGoldLevels,
			BoostCopper,
			BoostGold,
		} = Parts.PowerLevelingData;

		let h = [];
		h.push('<div class="dark-bg p5">');
		h.push('<h1 class="text-center bigger my-5">' + CityEntity['name'] + '</h1>')
		h.push('<div class="flex justify-content-center" style="gap:15px">');
		h.push('<div>' + FH.t('Boxes.PowerLeveling.StartLevel') + ': <input type="number" id="startLevel" step="1" min=0" max="1000" value="' + StartLevel + '"></div>');
		h.push('<div>' + FH.t('Boxes.PowerLeveling.EndLevel') + ': <input type="number" id="endLevel" step="1" min=10" max="1000" value="' + EndLevel + '"></div>');
		h.push('<div>' + FH.t('Boxes.PowerLeveling.OwnPartSum') +': <strong id="PowerLevelingBoxOwnPartSum">'+ FH.HTML.Format(FH.Main.round(OwnPartSum)) + `<img src="${srcLinks.get(`/city/gui/great_building_bonus_icons/great_building_bonus_forgepoints.png`,true)}" /></strong></div>`)
		h.push('</div>');
		
		h.push('<div class="pl-arc-buttons">');
		for (let Tier of HasGoldLevels ? ['copper', 'gold'] : ['copper']) {
			let Active = Tier === 'gold' ? BoostGold : BoostCopper;
			h.push('<div class="pl-arc-row gbTier-' + Tier + '"><span class="pl-arc-label"><img src="'+srcLinks.get(`/city/gui/great_building_bonus_icons/great_building_bonus_contribution_boost${Tier === 'gold' ? '_gold' : ''}.png`,true)+'" /></span><span class="btn-group">');
			for (let Bonus of Parts.GetContributionFactors(Tier)) {
				h.push('<button class="btn btn-mid btn-pl-arc' + (Bonus === Active ? ' btn-active' : '') + (Bonus === Parts.GetContributionBoost(Tier) ? ' arkBonus' : '') + '" data-tier="' + Tier + '" data-value="' + Bonus + '">' + Bonus + '%</button>');
			}
			h.push('</span></div>');
		}
		h.push('</div>');
		if (HasUnlockCosts) {
			h.push('<div class="flex center unlock-sum"><b>' + FH.t('Boxes.PowerLeveling.UnlockCostsSum') + ':</b> <span id="PowerLevelingBoxUnlockSum">' + Parts.GetUnlockSumHTML(UnlockSums) + '</span></div>');
		}
		h.push('</div>');

		h.push('<table class="foe-table">');

		h.push('<thead class="sticky" id="PowerLevelingBoxTableHead">');
		Parts.CalcTableHeadPowerLeveling(h);
		h.push('</thead>');

		h.push('<tbody id="PowerLevelingBoxTableBody">');
		Parts.CalcTableBodyPowerLeveling(h);
		h.push('</tbody>');

		h.push('</table>');

		$('#PowerLevelingBoxBody').html(h.join(''));
		Parts.InitPowerLevelingTooltips();
		Parts.PowerLevelingKey = Parts.GetPowerLevelingKey();
	},


	ShowCalculatorSettings: ()=> {
		// load other calculators settings if selected
		let useThisCalculator = JSON.parse(FH.Storage.getItem('ShowOwnPartOnAllGBs'))
		if ((!useThisCalculator && FH.Main.CurrentGB.Entity.player_id !== FH.Player.ID && Parts.View !== 'partcalc')
			|| (Parts.View === 'calculator' && FH.Main.CurrentGB.Entity.player_id !== FH.Player.ID)) {
			Calculator.ShowCalculatorSettings();
			return;	
		}

		let c = [],
			buttons, goldButtons,
			defaults = Parts.DefaultButtons,
			sB = FH.Storage.getItem('CustomPartCalcButtons'),
			sBG = FH.Storage.getItem('CustomPartCalcGoldButtons'),
			allGB = FH.Storage.getItem('ShowOwnPartOnAllGBs') || 'false',
			showMedals = FH.Storage.getItem('OwnPartShowMedals') || 'true',
			showPrints = FH.Storage.getItem('OwnPartShowBP') || 'true',
			minView = FH.Storage.getItem('OwnPartMinView') || 'false',
			showTotal = FH.Storage.getItem('OwnPartTotals') || 'false',
			autoOpen = FH.Storage.getItem('OwnPartAutoOpen') || 'false',
			includeStart = FH.Storage.getItem('OwnPartIncludeStart') || 'true',
			arcPerConversation = FH.Storage.getItem('OwnPartArcPerConversation') || 'false';
		
		function nV(tier = '') {
			return `<p class="new-row"><label>${FH.t('Boxes.Calculator.Settings.newValue')}:</label> <input type="number" class="settings-values ${tier}" style="width:30px"> <span class="btn btn-green btn-slim" onclick="Parts.SettingsInsertNewRow('${tier}')">+</span></p>`
		}
		
		buttons = Parts.GetButtonValues(sB, 'copper');
		goldButtons = Parts.GetButtonValues(sBG, 'gold');

		c.push('<section id="copperTierValues" class="flex gap p2">');
		buttons.forEach(bonus => {
			if(bonus === 'contribution_boost' || bonus === 'ark') 
				c.push(`<span class="btn-group"><input type="hidden" class="settings-values" value="contribution_boost"> <button class="btn btn-slim br">${Boosts.Sums.contribution_boost}%</button></span>`);
			
			else 
				c.push(`<span class="btn-group"><button class="btn btn-slim">${bonus}%</button> <input type="hidden" class="settings-values" value="${bonus}"> <span class="btn btn-delete btn-slim" onclick="Parts.SettingsRemoveRow(this)">x</span></span>`);
			
		});
		c.push(nV());
		c.push('</section>');

		c.push('<section id="goldTierValues" class="flex gap p2">');
		goldButtons.forEach(bonus => {
			if(bonus === 'contribution_boost_gold') 
				c.push(`<span class="btn-group"><input type="hidden" class="settings-values gold" value="contribution_boost_gold"> <button class="btn btn-slim br">${Boosts.Sums.contribution_boost_gold}%</button></span>`);
			
			else 
				c.push(`<span class="btn-group"><button class="btn btn-slim">${bonus}%</button> <input type="hidden" class="settings-values gold" value="${bonus}"> <span class="btn btn-delete btn-slim" onclick="Parts.SettingsRemoveRow(this)">x</span></span>`);
			
		});
		c.push(nV('gold'));
		c.push('</section>');

		c.push(`<div class="bbd p5">
				<input type="checkbox" id="autoOpen" class="autoOpen game-cursor" ${((autoOpen == 'true') ? 'checked' : '')}> <label for="autoOpen">${FH.t('Settings.ShowOwnPartAutoOpen.Desc')}</label><br>
				<input type="checkbox" id="arcPerConversation" class="arcPerConversation game-cursor" ${((arcPerConversation == 'true') ? 'checked' : '')}> <label for="arcPerConversation">${FH.t('Boxes.Calculator.ForderBonusPerConversation')}</label>
				<input id="copyformatpergb" class="copyformatpergb game-cursor" ${(Parts.CopyFormatPerGB ? 'checked' : '')} type="checkbox"> <label for="copyformatpergb">${FH.t('Boxes.OwnpartCalculator.CopyFormatPerGB')}</label><hr/>
				<b>${FH.t('General.DisplaySettings')}</b><br>
				<input type="checkbox" id="showmedals" class="showmedals game-cursor" ${((showMedals == 'true') ? 'checked' : '')}> <label for="showmedals">${FH.t('Settings.ShowOwnPartMedals.Desc')}</label><br>
				<input type="checkbox" id="showprints" class="showprints game-cursor" ${((showPrints == 'true') ? 'checked' : '')}> <label for="showprints">${FH.t('Settings.ShowOwnPartBP.Desc')}</label><br>
				<input type="checkbox" id="minview" class="minview game-cursor" ${((minView == 'true') ? 'checked' : '')}> <label for="minview">${FH.t('Settings.ShowOwnPartMinView.Desc')}</label><br>
				<input type="checkbox" id="showtotal" class="showtotal game-cursor" ${((showTotal == 'true') ? 'checked' : '')}> <label for="showtotal">${FH.t('Settings.ShowOwnPartTotals.Desc')}</label><br>
				<input type="checkbox" id="includeStart" class="includeStart game-cursor" ${((includeStart == 'true') ? 'checked' : '')}> <label for="includeStart">${FH.t('Settings.ShowOwnPartIncludeStart.Desc')}</label><br>
				<input type="checkbox" id="openonaliengb" class="openonaliengb game-cursor" ${((allGB == 'true') ? 'checked' : '')}> <label for="openonaliengb">${FH.t('Settings.ShowOwnPartOnAllGBs.Desc')}</label><br>
			</div>
			<button id="save-calculator-settings" class="btn saveSettings" onclick="Parts.SettingsSaveValues()">${FH.t('Boxes.Calculator.Settings.Save')}</button>`);

		$('#OwnPartBoxSettingsBox').html(c.join(''));
	},


	GetButtonValues: (stored, tier)=> {
		let arcKey = tier === 'gold' ? 'contribution_boost_gold' : 'contribution_boost';
		let buttons = stored ? JSON.parse(stored) : null;

		if (!Array.isArray(buttons) || buttons.length === 0) {
			buttons = [...Parts.DefaultButtons[tier]];
		}

		if (tier === 'copper') buttons = buttons.map(b => b === 'ark' ? arcKey : b);
		if (!buttons.includes(arcKey)) buttons.push(arcKey);

		buttons = buttons.filter((item, index) => buttons.indexOf(item) === index); // remove duplicates
		buttons.sort((a, b) => a - b);

		return buttons;
	},


	SettingsInsertNewRow: (tier = '')=> {
		let nV = `<p class="new-row">${FH.t('Boxes.Calculator.Settings.newValue')}: <input type="number" class="settings-values ${tier}" style="width:30px"> <span class="btn btn-green btn-slim br" onclick="Parts.SettingsInsertNewRow('${tier}')">+</span></p>`;

		$(nV).insertAfter( $((tier==='gold'? '#goldTierValues' : '#copperTierValues') + ' .new-row:eq(-1)') );
	},


	SettingsRemoveRow: ($this)=> {
		$($this).closest('.btn-group').fadeToggle('fast', function() {
			$(this).remove();
		});
	},


	SettingsSaveValues: ()=> {
		let values = [], goldValues = [];

		$('.settings-values').each(function() {
			let v = $(this).val().trim();

			if ($(this).hasClass('gold') && v) {
				if (v !== 'ark' && !v.includes('contribution_boost')) goldValues.push( parseFloat(v) );
				else goldValues.push(v);
			}
			else if (v) {
				if (v !== 'ark' && !v.includes('contribution_boost')) values.push( parseFloat(v) );
				else values.push(v);
			}
		});

		FH.Storage.setItem('CustomPartCalcButtons', JSON.stringify(values));
		FH.Storage.setItem('CustomPartCalcGoldButtons', JSON.stringify(goldValues));

		let OldCopyFormatPerGB = Parts.CopyFormatPerGB;
		Parts.CopyFormatPerGB = $('.copyformatpergb').prop('checked');
		FH.Storage.setItem(Parts.GetStorageKey('CopyFormatPerGB', null), Parts.CopyFormatPerGB);

		let openforeignGB = true;
		if ($("#openonaliengb").is(':not(:checked)'))
			openforeignGB = false;
		FH.Storage.setItem('ShowOwnPartOnAllGBs',openforeignGB);

		let showMedals = true;
		if ($("#showmedals").is(':not(:checked)'))
			showMedals = false;
		FH.Storage.setItem('OwnPartShowMedals',showMedals);

		let showPrints = true;
		if ($("#showprints").is(':not(:checked)'))
			showPrints = false;
		FH.Storage.setItem('OwnPartShowBP',showPrints);

		let minView = true;
		if ($("#minview").is(':not(:checked)'))
			minView = false;
		FH.Storage.setItem('OwnPartMinView',minView);

		let showTotal = $("#showtotal").is(':checked');
		FH.Storage.setItem('OwnPartTotals', showTotal);
		
		let autoOpen = true;
		if ($("#autoOpen").is(':not(:checked)'))
			autoOpen = false;
		FH.Storage.setItem('OwnPartAutoOpen',autoOpen);
		let includeStart = true;
		if ($("#includeStart").is(':not(:checked)'))
			includeStart = false;
		FH.Storage.setItem('OwnPartIncludeStart',includeStart);

		let arcPerConversation = $("#arcPerConversation").is(':checked');
		FH.Storage.setItem('OwnPartArcPerConversation', arcPerConversation);
		if (arcPerConversation !== Parts.ArcPerConversation) {
			Parts.ArcPerConversation = arcPerConversation;
			Parts.GetConversationBonus();
		}

		$(`#OwnPartBoxSettingsBox`).fadeToggle('fast', function(){
			$(this).remove();

			if (Parts.CopyFormatPerGB !== OldCopyFormatPerGB) Parts.FirstCycle = true;
			Parts.CalcBody();
		});
	},

	setDonation: (value) => {
		if (!Parts.allowCopyPlace)
			FH.helper.str.copyToClipboardLegacy(String(value));
		else { //Set Cursor to input field
			mouseActions.randomClick([189, -62, 'Center']);
			KeyboardEvents.paste(String(value));
		}
	}
}