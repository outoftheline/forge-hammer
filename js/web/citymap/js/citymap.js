/*
 * Copyright (C) 2026 FoE-Helper team
 * Copyright (C) 2026 Forge Hammer
 * Licensed under AGPL - see LICENSE.md for details.
 */


let CityMap = {

	CityData: null,
	EfficiencyFactor: 0,
	map: {
		scale: 100,
		outpostScale: 100,
		view: 'skew',
		gridSize: 1,
	},
	Main: {
		unlockedAreas: null,
		blockedAreas: null,
	},
	OtherPlayer: {
		mapData: {},
		mapDataRaw: {},
		unlockedAreas: null,
		eraName: null,
		name: ''
	},
	cultural_outpost: {
		data: {},
		areas: []
	},
	era_outpost: {
		data: null,
		areas: [],
	},
	stellar_city: {
		data: {},
		areas: []
	},
	guild_raids: {
		data: null,
		areas: [],
		stats: null,
		level: 0
	},
	metrics: {
		buildings: 0,
		qiBuildings: 0,
		qiArea: 0,
		gbgBuildings: 0,
		gbgArea: 0,
		geBuildings: 0,
		geArea: 0,
		renovatableBuildings: 0,
		renovatableBuildingsArea: 0,
		fspDisabledBuildings: 0,
		fspDisabledBuildingsArea: 0,
		roadlessBuildings: 0,
		roadlessBuildingsArea: 0,
		connectedBuildings: 0,
		connectedBuildingsArea: 0,
		limitedBuildings: 0,
		limitedBuildingsArea: 0,
		roads: 0,
		roadsArea: 0,
		area: 0,
		areaOccupied: 0,
		areaAvailable: 0,
		buildingAreas: [],
		buildingTypes: []
	},
	mode: 'normal',
	ratingValues: [],
	ratingPerTile: true,
	ratingWeighted: false, // false: relative to city average, true: weighted like the efficiency rating
	buildingData: null,
	heatData: null,

	FixedBuildingTypes: ['off_grid', 'impediment', 'outpost_ship', 'hub_main', 'hub_part', 'friends_tavern'],

	/**
	 * A Promise that resolves with an object mapping building IDs to their corresponding upgraded building IDs
	 * for buildings related to ascended upgrades.
	 */
	AscendingBuildings: new Promise((resolve) => {
		let timer = () => {
			if (FH.Main.BuildingUpgrades) { //OLD!!!
				resolve (Object.assign({},...Object.values(FH.Main.BuildingUpgrades).filter(x => x.upgradeItem.id.includes("ascended")).map(x=>x.upgradeSteps[0].buildingIds.map((Id,i)=>({[Id]:x.upgradeSteps[1].buildingIds[i]}))).flat())) 
			} else if (Kits.ascendableBuildings) { //NEW!!!
				resolve (Kits.ascendableBuildings)
			} else {
				setTimeout(timer,500)
			}
		}
		timer();
	}),


	/**
	 * Initializes the City Map based on the selected map type and user preferences
	 *
	 * @param {Object} event - An optional event object passed when triggered. If not provided, it toggles the visibility of the map UI.
	 */
	init: (event)=> {
		let Title = FH.t('Boxes.CityMap.YourCity');

		// grid sizing and view
		let scale = FH.Storage.getItem('CityMapScale'),
			outpostScale = FH.Storage.getItem('OutpostMapScale'),
			view = FH.Storage.getItem('CityMapView');
		if (null !== scale)
			CityMap.map.scale = parseInt(scale);
		if (null !== view)
			CityMap.map.view = view;
		if (null !== outpostScale)
			CityMap.map.outpostScale = parseInt(outpostScale);

		// view mode + heat map settings
		let mode = FH.Storage.getItem('CityMapMode'),
			ratingValues = FH.Storage.getItem('CityMapRatingValues'),
			ratingPerTile = FH.Storage.getItem('CityMapRatingPerTile'),
			ratingWeighted = FH.Storage.getItem('CityMapRatingWeighted');
		if (mode === 'normal' || mode === 'efficiency')
			CityMap.mode = mode;
		if (null !== ratingValues) {
			try {
				let parsed = JSON.parse(ratingValues);
				if (Array.isArray(parsed)) CityMap.ratingValues = parsed;
			} catch (e) {}
		}
		if (null !== ratingPerTile)
			CityMap.ratingPerTile = (ratingPerTile === 'true' || ratingPerTile === true);
		if (null !== ratingWeighted)
			CityMap.ratingWeighted = (ratingWeighted === 'true' || ratingWeighted === true);

		let Data = FH.Main.CityMapData;
		if (FH.ActiveMap === "cultural_outpost" || FH.ActiveMap === "era_outpost" || FH.ActiveMap === "stellar_city")
			Data = CityMap[FH.ActiveMap].data;
		else if (FH.ActiveMap === "guild_raids") {
			Data = CityMap[FH.ActiveMap].data;
			Title = FH.t('Boxes.General.Quantum_Incursion.short')+' '+FH.t('Boxes.General.Level')+' '+CityMap.guild_raids.level;
		}
		else if (FH.ActiveMap === "OtherPlayer") {
			Data = CityMap.OtherPlayer.mapData;
			Title = CityMap.OtherPlayer.name;
		}

		if( $('#citymap-main').length < 1 ) {
			FH.HTML.AddCssFile('citymap');

			FH.HTML.Box({
				id: 'citymap-main',
				title: Title,
				auto_close: true,
				dragdrop: true,
				resize: true,
				minimize : true,
				popout: true
			});

			setTimeout(()=>{
				CityMap.PrepareBox(Title,'citymap-main');
			}, 100);
		}
		else if (!event) {
			FH.HTML.CloseOpenBox('citymap-main');
			return;
		}

		setTimeout(()=>{
			CityMap.SetMapBuildings(Data);
		}, 100);
	},


	checkOutpostBuildings: () => {
		if (FH.ActiveMap !== "cultural_outpost" && FH.ActiveMap !== "guild_raids" && FH.ActiveMap !== "stellar_city") {
			FH.HammerBar.removeItem('alertcountdown');
			return;
		}

		function filterByTransitionTime(items, thresholdSeconds = 300) {
			let sorted = [...items].sort(
				(a, b) => a.state.next_state_transition_at - b.state.next_state_transition_at
			);

			let result = [];
			for (let item of sorted) {
				let last = result[result.length - 1];
				if (last && item.state.next_state_transition_at - last.state.next_state_transition_at <= thresholdSeconds) {
					result[result.length - 1] = item;
				}
				else {
					if (item.state.next_state_transition_in > 60) // ignore production times of 1min or less
						result.push(item);
				}
			}
			return result;
		}

		let buildings = Object.values(CityMap[FH.ActiveMap]?.data || {}).filter(x => x?.state?.next_state_transition_at !== undefined && x.type !== 'main_building' && x?.state?.pausedAt === undefined);
		buildings = filterByTransitionTime(buildings);

		const map = FH.ActiveMap;

		FH.Alerts.getAll().then(existingAlerts => {
			if (FH.ActiveMap !== map) return;
			const alertTitle = FH.t("General."+FH.ActiveMap);
			const existingExpires = new Set(
				(existingAlerts || [])
					.filter(a => a.data.title === alertTitle)
					.map(a => a.data.expires)
			);

			let countdowns = ``;
			for (let bldg of buildings) {
				const expiresMs = bldg.state.next_state_transition_at * 1000;
				const isActive = existingExpires.has(expiresMs) ? ' active' : '';
				const title = bldg.state.__class__ === "ProducingState" ? FH.t("General.Collection") : FH.t("General.Construction");
				countdowns += `<li class="countdown ${bldg.state.__class__}${isActive} ${bldg.type}" data-time="${bldg.state.next_state_transition_at}">
					${moment.unix(bldg.state.next_state_transition_at).format('HH:mm')} ${title}
				</li>`;
			}

			FH.HammerBar.setItem({
				id: 'alertcountdown',
				maps: [map],
				content: `<img class="clickable" src="${FH.extUrl}images/menu/alerts.png" onclick="FH.Alerts.show()" />
					<ul class="slidedown simpleList">${countdowns}</ul>`,
				onClick: (e) => {
					const li = $(e.target).closest('li');
					if (li.length === 0) return;

					const expires = li.data('time') * 1000;

					if (li.hasClass('active')) {
						FH.Alerts.getAll().then(alerts => {
							(alerts || [])
								.filter(a => a.data.title === alertTitle && a.data.expires === expires)
								.forEach(a => FH.Alerts.delete(a.id));
							li.removeClass('active');
						});
						return;
					}

					FH.Alerts.add({
						title: alertTitle,
						body: "",
						expires: expires,
						repeat: -1,
						persistent: true,
						tag: '',
						category: 'default',
						vibrate: false,
						actions: null
					});
					li.addClass('active');
				}
			});
		});
	},


	/**
	 * Prepares and initializes the main UI box and sidebar for the City Map.
	 *
	 * This function:
	 * - Sets up the FH.HTML.structure for the map container and sidebar.
	 * - Adds event listeners for view changes and scale adjustments.
	 * - Configures filters and action buttons (e.g., meta info copy, submit box).
	 * - Handles different map contexts: main city, cultural outposts, era outposts, guild raids, and other players.
	 * - Populates the sidebar with statistics or building lists specific to the active map.
	 *
	 * @param {string} Title - The title of the map box.
	 * @param {string} [elemId="citymap-main"] - The ID of the box element.
	 */
	PrepareBox: (Title,elemId="citymap-main")=> {	
		let oB = $('#'+elemId+'Body'),
			wrapper = $('<div id="citymap-wrapper" />'),
			menu = $('<div id="city-map-menu" />'),
			menuBottom = $('<div id="city-map-menu-bottom" />');

		/* scale */
		let scaleUnit = CityMap.map.scale;
		if (FH.ActiveMap === "cultural_outpost" || FH.ActiveMap === "era_outpost" || FH.ActiveMap === "guild_raids" || FH.ActiveMap === "stellar_city") 
			scaleUnit = CityMap.map.outpostScale;

		wrapper
			.append($('<div id="map-container" />')
				.append($(`<div id="grid-outer" data-unit="${scaleUnit}" data-view="${CityMap.map.view}" />`)
					.append($('<div id="map-grid" />'))
					.append($('<div id="map-buildings" />'))))
			.append($('<div id="sidebar" />'));

		$('#'+elemId+'Header > .title').attr('id', 'map' + CityMap.hashCode(Title));

		if (FH.ActiveMap === "cultural_outpost" || FH.ActiveMap === "era_outpost" || FH.ActiveMap === "guild_raids" || FH.ActiveMap === "stellar_city") {
			oB.addClass('outpost').addClass(FH.ActiveMap)
		}

		/* change view */
		let dropView = $('<select id="menu-view" class="game-cursor" />')
			.append($('<option class="game-cursor" data-view="normal" />').prop('selected', CityMap.map.view === 'normal').text(FH.t('Boxes.CityMap.NormalPerspecitve')) )
			.append($('<option class="game-cursor" data-view="turned" />').prop('selected', CityMap.map.view === 'turned').text(FH.t('Boxes.CityMap.TurnedPerspecitve')) )
			.append($('<option class="game-cursor" data-view="skew" />').prop('selected', CityMap.map.view === 'skew').text(FH.t('Boxes.CityMap.CavalierPerspecitve')) );

		$('#'+elemId).on('click', '.viewmode-switcher .btn', function(){
			CityMap.setMode(CityMap.mode === 'normal' ? 'efficiency' : 'normal');
		});

		$('#'+elemId).on('change', '.map-rating input', function(){
			let wrap = CityMap.find('.map-rating');
			CityMap.ratingValues = wrap.find('input[data-rating]:checked').map((i, el) => el.value).get();
			CityMap.ratingPerTile = wrap.find('#maprating-pertile').is(':checked');
			CityMap.ratingWeighted = wrap.find('input[name="maprating-mode"]:checked').val() === 'weighted';
			FH.Storage.setItem('CityMapRatingValues', JSON.stringify(CityMap.ratingValues));
			FH.Storage.setItem('CityMapRatingPerTile', CityMap.ratingPerTile);
			FH.Storage.setItem('CityMapRatingWeighted', CityMap.ratingWeighted);
			CityMap.updateRatingControls();
			CityMap.applyHeatMap();
		});

		$('#'+elemId).on('change', '#menu-view', function(){
			let view = $('#menu-view option:selected').data('view');
			$('#grid-outer').attr('data-view', view);
			FH.Storage.setItem('CityMapView', view);
		});
		
		let scaleView = $('<select id="scale-view" class="game-cursor" />')
			.append( $('<option class="game-cursor" data-scale="60" />').prop('selected', scaleUnit === 60).text('60%') )
			.append( $('<option class="game-cursor" data-scale="80" />').prop('selected', scaleUnit === 80).text('80%') )
			.append( $('<option class="game-cursor" data-scale="100" />').prop('selected', scaleUnit === 100).text('100%') )
			.append( $('<option class="game-cursor" data-scale="120" />').prop('selected', scaleUnit === 120).text('120%') )
			.append( $('<option class="game-cursor" data-scale="140" />').prop('selected', scaleUnit === 140).text('140%') )
			.append( $('<option class="game-cursor" data-scale="160" />').prop('selected', scaleUnit === 160).text('160%') )
			.append( $('<option class="game-cursor" data-scale="180" />').prop('selected', scaleUnit === 180).text('180%') )
		;

		menu.append(dropView).append(scaleView);

		$('#'+elemId).on('change', '#scale-view', function(){
			let unit = parseInt($('#scale-view option:selected').data('scale'));
			$('#grid-outer').attr('data-unit', unit);

			if (FH.ActiveMap === "cultural_outpost" || FH.ActiveMap === "era_outpost" || FH.ActiveMap === "guild_raids" || FH.ActiveMap === "stellar_city") {
				FH.Storage.setItem('OutpostMapScale', unit);
				CityMap.map.outpostScale = unit;
			}
			else {
				FH.Storage.setItem('CityMapScale', unit);
				CityMap.map.scale = unit;	
			}

			$('#map-container').scrollTo( CityMap.find('.highlighted') , 800, {offset: {left: -280, top: -280}, easing: 'swing'});
		});

		// Button for submit Box
		if (FH.ActiveMap === 'main' || FH.ActiveMap === 'reconstruction' || FH.ActiveMap === 'OtherPlayer') {
			menu.append($('<div class="mapTopRight"><span class="mapFilterCounter"></span> <input type="search" id="BuildingsFilter" placeholder="'+ FH.t('Boxes.CityMap.FilterBuildings') +'" oninput="CityMap.filterBuildings(this.value)"></div>'));
			menuBottom
				.append($(`<div class="viewmode-switcher flex gap itemscenter"><span class="btn btn-mid">${FH.t('Boxes.CityMap.ViewModeChange')}</span><b class="viewmode-name"></b></div>`))
				.append($('<div class="btn-group" />')
					.append($('<button class="btn btn-mid ml-auto" />').attr({ id: 'copy-meta-infos', onclick: 'CityMap.copyMetaInfos()' }).text(FH.t('Boxes.CityMap.CopyMetaInfos')))
					.append($(`<a id="open-planner" class="btn btn-mid ml-auto" href="${FH.extUrl}planner/index.html" target="_blank" onclick="CityMap.openPlanner()" />`).text(FH.t('Boxes.CityMap.SendToPlanner')))
				);
		}
		oB.append(wrapper);

		if (FH.ActiveMap === "guild_raids")
			if (CityMap.guild_raids.data) {
				menu.append($(`<button class="btn ml-auto" id="copy-meta-infos" onclick="CityMap.copyMetaInfos()" style="margin-left:auto" />`).text(FH.t('Boxes.CityMap.CopyMetaInfos')));
				$("#sidebar").append(CityMap.showQIBuildingList());
			}

		wrapper.append(menu).append(menuBottom);

		if (FH.ActiveMap === "cultural_outpost" || FH.ActiveMap === "era_outpost" || FH.ActiveMap === "stellar_city") 
			$("#sidebar").append(CityMap.showOutpostBuildings());
		
		if (FH.ActiveMap === "cultural_outpost")
			$('#citymap-wrapper').append('<span class="btn btn-mid openOverview" onClick="Outposts.BuildInfoBox()">'+FH.t('Menu.OutP.Title')+'</span>');

		if (FH.ActiveMap === 'OtherPlayer') {
			let townhall = (Object.values(CityMap.OtherPlayer.mapData).find(x => x.type === 'main_building'));
			CityMap.OtherPlayer.eraName = townhall.cityentity_id?.split('_')[1] || townhall.entityId?.split('_')[1];

			$("#sidebar").append($('<a id="openEfficiencyRating" class="btn" onclick="Productions.ShowRating(true,\''+CityMap.OtherPlayer.eraName+'\')">'+ FH.t('Menu.ProductionsRating.Title') +'</a>'));
		}
	},


	BuildGrid: () => {	
		let ua = CityMap.Main.unlockedAreas;
		if (FH.ActiveMap === "OtherPlayer")
			ua = CityMap.OtherPlayer.unlockedAreas;
		let xOffset = 0;
		let yOffset = 0;
		if (FH.ActiveMap === "cultural_outpost") {
			ua = CityMap[FH.ActiveMap].areas;
			xOffset = 500;
		}
		else if (FH.ActiveMap === "era_outpost") {
			ua = CityMap[FH.ActiveMap].areas;
			yOffset = 500;
		}
		else if (FH.ActiveMap === "stellar_city") {
			ua = CityMap[FH.ActiveMap].areas;
			yOffset = 1000;
		}
		else if (FH.ActiveMap === "guild_raids") {
			ua = CityMap[FH.ActiveMap].areas;
			yOffset = 500;
			xOffset = 500;
		}

		for (let i in ua) {
			if(!ua.hasOwnProperty(i)) break;

			let x = (((ua[i]['x']-xOffset) * CityMap.map.gridSize) ),
				y = (((ua[i]['y']-yOffset) * CityMap.map.gridSize) );

			let a = $('<span />')
				.addClass('map-bg')
				.css({
					left: x + 'em',
					top: y + 'em',
				});

			// initial grid
			if(ua[i]['width'] === 16 && ua[i]['length'] === 16) {
				a.addClass('startmap');
			}

			$('#map-grid').append(a);
		}
	},


	SetGridBoundaries: (pos) => {
		let container = $('#map-container'),
			grid = $('#grid-outer'),
			visibleArea = 80;

		let minLeft = visibleArea - grid.outerWidth(),
			maxLeft = container.width() - visibleArea,
			minTop = visibleArea - grid.outerHeight(),
			maxTop = container.height() - visibleArea;

		return {
			left: Math.min(maxLeft, Math.max(minLeft, pos.left)),
			top: Math.min(maxTop, Math.max(minTop, pos.top))
		};
	},


	/**
	 * (Re)creates the draggable of the map grid
	 */
	initGridDrag: () => {
		let grid = $('#grid-outer');
		if (!grid.length) return;

		if (grid.draggable('instance')) grid.draggable('destroy');

		grid.draggable({
			drag: (event, ui) => {
				Object.assign(ui.position, CityMap.SetGridBoundaries(ui.position));
			},
			stop: (event, ui) => {
				let view = JSON.parse(FH.Storage.getItem('CityMapViewOffset')) || {};
				view[FH.ActiveMap + '_' + CityMap.map.view] = {top: ui.position.top, left: ui.position.left};

				FH.Storage.setItem('CityMapViewOffset', JSON.stringify(view));
			}
		});
	},


	/**
	 * Selector scoped to the city map box (needed for popout)
	 */
	find: (selector) => $('#citymap-main').find(selector),


	SetOutpostBuildings: () => {
		$('#grid-outer').find('.map-bg').remove();
		$('#grid-outer').find('.entity').remove();

		let cssPosition = JSON.parse(FH.Storage.getItem('CityMapViewOffset'))||null;
		if (cssPosition) {
			let key = Object.keys(cssPosition).find(x => x == [FH.ActiveMap+'_'+CityMap.map.view]);
			if (key) {
				$('#grid-outer').css({
					'top': cssPosition[key].top+'px',
					'left': cssPosition[key].left+'px'
				});
			}
		}

		CityMap.BuildGrid();

		let buildings = CityMap[FH.ActiveMap].data;
		let xOffset = 0, yOffset = 0;
		if (FH.ActiveMap === "era_outpost") 
			yOffset = 500;
		else if (FH.ActiveMap === "cultural_outpost") 
			xOffset = 500;
		else if (FH.ActiveMap === "stellar_city") 
			yOffset = 1000;
		else if (FH.ActiveMap === "guild_raids") {
			xOffset = 500;
			yOffset = 500;
		}

		for (let b in buildings) {
			let x = (buildings[b]['x'] || 0) - xOffset;
			let y = (buildings[b]['y'] || 0) - yOffset;
			let CityMapEntity = buildings[b],
				d = FH.Main.CityEntities[CityMapEntity['cityentity_id']],
				BuildingSize = CityMap.GetBuildingSize(CityMapEntity),

				xx = (parseInt(x) * CityMap.map.gridSize),
				yy = (parseInt(y) * CityMap.map.gridSize),
				xsize = ((parseInt(BuildingSize['xsize']) * CityMap.map.gridSize)),
				ysize = ((parseInt(BuildingSize['ysize']) * CityMap.map.gridSize))
				
				let collectSoon = "";
				let thresholdTime = 10800;
				let hours = CityMapEntity.state?.next_state_transition_in ? Math.round(CityMapEntity.state.next_state_transition_in/60/60*100) : 0;
				if (FH.ActiveMap === "guild_raids" && CityMapEntity.state?.__class__ === "ProducingState" && CityMapEntity.state.next_state_transition_in < thresholdTime) {
					collectSoon = " collectSoon collect" + (hours < 100 ? "" : hours);
				}
				let collectionString = FH.helper.str.Replacer(FH.t('Boxes.CityMap.CollectSoon'), {hours: hours/100})
				let f = $('<span />').addClass('entity ' + (d.type ? d.type : d.asset_id) + collectSoon).css({
					width: xsize + 'em',
					height: ysize + 'em',
					left: xx + 'em',
					top: yy + 'em'
				})
				.attr('data-original-title', d['name'] + ', ' + BuildingSize['ysize']+ 'x' +BuildingSize['xsize'] + 
					(collectSoon != "" ? '<br>'+collectionString : '') )
				.attr('data-entityid', CityMapEntity['id']);

			$('#map-buildings').append( f );
		}

		$('#citymap-wrapper [data-original-title]').tooltip({
			container: 'body',
			html: true,
		});

		CityMap.initGridDrag();
	},


	showQIStats: () => {
		if (!CityMap.guild_raids.data) return;

		let out = '<div class="metaSums">';
		out += '<p class="text-center"><i>'+FH.t('Boxes.CityMap.QIHint')+'</i></p>';
		out += '<div class="flex between" style="margin-bottom: 10px;">';
        out += '<span><img src="'+srcLinks.get(`/shared/gui/constructionmenu/icon_expansion.png`,true)+'" />' +  CityMap.guild_raids.areas.length + '</span>';
		out += '<div class="popStats"><span class="prod population">'+CityMap.guild_raids.stats.availablePopulation+'/'+CityMap.guild_raids.stats.totalPopulation+'</span> ';
		let euphoria = Math.round(CityMap.guild_raids.stats.euphoriaBoost*100);
		out += '<span class="prod happiness euphoria'+euphoria+'" title="'+CityMap.guild_raids.stats.euphoria+'">'+euphoria+'%</span></div>';
		out += '</div>';

		out += '<div class="productions">';
		for (let [prod, value] of Object.entries(CityMap.guild_raids.stats.resources)) {
			out += '<span class="'+prod+'">'+srcLinks.icons(prod);
				out += FH.HTML.Format(value);
			out += "</span> ";
		}
		out += '</div><div class="boosts">';
		for (let [boost, value] of Object.entries(CityMap.guild_raids.stats.boosts)) {
			if (boost.includes("action_points"))
				out += '<span class="'+boost+'">'+srcLinks.icons(boost)+value+"</span> ";
			else 
				out += '<span class="'+boost+'">'+srcLinks.icons(boost)+value+"%</span> ";
		}
		
		out += "</div></div>";
		return out;
	},


	showQIBuildingList: () => {
		if (!CityMap.guild_raids.data) return;
		let boosts = Boosts.Sums;
		let buildings = Object.values(CityMap.guild_raids.data);
		
		CityMap.guild_raids.stats = { 
			resources: {
				guild_raids_chrono_alloy: 0,
				guild_raids_money: 0,
				guild_raids_supplies: 0,
			},
			boosts: {},
			euphoria: 0,
			euphoriaBoost: 1.5,
			totalPopulation: 0,
			availablePopulation: 0
		};

		let out = '<table class="foe-table allBuildings">'
		out += '<thead><tr><th colspan="2">'+FH.t('Boxes.CityMap.Building')+'</th><th class="population textright"></th><th class="happiness textright"></th><th>'+FH.t('Boxes.CityMap.Boosts')+'</th></tr></thead>'
		out += "<tbody>"

		let uniques = {};
		for (let b of buildings) {
			if (!uniques[b.cityentity_id]) 
				uniques[b.cityentity_id] = 1
			else 
				uniques[b.cityentity_id] += 1
		}
		let uniqueBuildings = [];
		for (let [id,count] of Object.entries(uniques)){
			let building = CityMap.setQIBuilding(FH.Main.CityEntities[id]);
			building.count = count;
			uniqueBuildings.push(building);
			
			CityMap.guild_raids.stats.euphoria += building.euphoria*count || 0;
			CityMap.guild_raids.stats.totalPopulation += (building.population >= 0 ? building.population*count : 0);
			CityMap.guild_raids.stats.availablePopulation += building.population*count;
		}
		uniqueBuildings.sort((a, b) => {
			if (a.entityId < b.entityId) return -1
			if (a.entityId > b.entityId) return 1
			return 0
		});


		let euphoriaFactor = CityMap.guild_raids.stats.euphoria/CityMap.guild_raids.stats.totalPopulation;
		CityMap.guild_raids.stats.euphoriaBoost = 1.5;
		if (euphoriaFactor <= 0.2) CityMap.guild_raids.stats.euphoriaBoost = 0.2;
		else if (euphoriaFactor > 0.20 && euphoriaFactor <= 0.60) CityMap.guild_raids.stats.euphoriaBoost = 0.6;
		else if (euphoriaFactor > 0.60 && euphoriaFactor <= 0.80) CityMap.guild_raids.stats.euphoriaBoost = 0.8;
		else if (euphoriaFactor > 0.80 && euphoriaFactor <= 1.20) CityMap.guild_raids.stats.euphoriaBoost = 1;
		else if (euphoriaFactor > 1.20 && euphoriaFactor <= 1.40) CityMap.guild_raids.stats.euphoriaBoost = 1.1;
		else if (euphoriaFactor > 1.40 && euphoriaFactor < 2.0) CityMap.guild_raids.stats.euphoriaBoost = 1.2;

		for (let building of uniqueBuildings) {
			if (building.type === "impediment" || building.type === "street") continue;
			out += "<tr class='"+building.type+"'>" + 
					"<td><div class='building' data-original-title='"+building.name+"'>" + 
						"<img src='" + srcLinks.getBuilding(building.entityId) + "'>" +
					"</div></td>" +
					"<td>" + (building.count>1?"x"+building.count:"") + "</td>"
			out += '<td class="textright">' + building.population + "</td>"
			out += '<td class="textright">' + building.euphoria + "</td>"
			out += "<td>"
			if (building.production !== null) {
				if (building.type === "goods" || building.type === "military") {
					out += (building.type === "goods" ? "+20 = " : "+10 = ")
					out += (building.production.guild_raids_supplies ? '<span class="prod guild_raids_supplies">'+FH.HTML.Format(building.production.guild_raids_supplies*-1.0)+'</span> ' : " ")
					out += (building.production.guild_raids_money ? '<span class="prod guild_raids_money">'+FH.HTML.Format(building.production.guild_raids_money*-1.0)+'</span> ' : "")	
				}
				else {
					let euphoriaBoost = CityMap.guild_raids.stats.euphoriaBoost;
					for (let [prod, value] of Object.entries(building.production)) {
						// add coin and supply boosts
						let boost = 0;
						if (prod.includes('suppl')) 
							boost += boosts.guild_raids_supplies_production || 0;
						else if (prod.includes('money')) 
							boost += boosts.guild_raids_coins_production || 0;

						// dont boost main building productions
						if (building.type === "main_building") {
							euphoriaBoost = 1;
							boost = 0;
						}
						let boostedValue = Math.round(value*(euphoriaBoost+(boost/100)))
						out += srcLinks.icons(prod)+FH.HTML.Format(boostedValue)+" ";
						CityMap.guild_raids.stats.resources[prod] += boostedValue*building.count;
					}
				}
			}
			if (building.boosts !== null) {
				for (let boost of building.boosts) {
					let percentChar = (boost.type.includes("action_points") ? " " : "% ")
					out += srcLinks.icons(boost.type)+boost.value+percentChar;
					CityMap.guild_raids.stats.boosts.hasOwnProperty(boost.type) ? CityMap.guild_raids.stats.boosts[boost.type] += boost.value*building.count : CityMap.guild_raids.stats.boosts[boost.type] = boost.value*building.count;
				}
			}
			out += "</td></tr>";
		}
		out += "</tbody></table>";

		let stats = CityMap.showQIStats();

		return stats + out;
	},


	setQIBuilding: (data) => {
		let production = data.components?.AllAge?.production?.options
		if (production !== undefined && production.length === 1) // goods and units have multiple production options, rest has one
			production = data.components?.AllAge?.production?.options[0]?.products[0]?.playerResources?.resources
		else if (production !== undefined && production.length > 1) 
			production = data.components?.AllAge?.production?.options[3]?.products[0]?.requirements?.resources
		if (data.type === "main_building")
			production = data.available_products[0].product.resources

		let euphoria = data.components?.AllAge?.staticResources?.resources?.resources?.guild_raids_happiness
		let boosts = data.components?.AllAge?.boosts?.boosts
		let population = data.components?.AllAge?.staticResources?.resources?.resources.guild_raids_population

		return {
			name: data.name,
			boosts: boosts || null,
			euphoria: euphoria || 0,
			population: population || 0,
			production: production || null,
			type: data.type,
			entityId: data.asset_id,
			count: 1,
		}
	},


	setOutpostBuilding: (data) => {
		if (FH.ActiveMap === "stellar_city") return CityMap.setStellarBuilding(data);

		let production = data.components?.AllAge?.production?.options;
		if (production !== undefined && production.length === 1) // goods and units have multiple production options, rest has one
			production = data.components?.AllAge?.production?.options[0]?.products[0]?.playerResources?.resources;
		else if (production !== undefined && production.length > 1) 
			production = data.components?.AllAge?.production?.options[3]?.products[0]?.requirements?.resources;
		if (data.type === "main_building" || data.type === "residential") {
			if (data.available_products)
				production = data.available_products[0]?.product?.resources;
		}

		// grab the name of the population from the building id
		/// cultural settlements
		let populationName = data.id.split("_")[1].toLowerCase(); // id parts: vikings, japanese, egyptians, aztecs, muhgals, polynesia, pirates
		/// era settlements
		if (FH.ActiveMap === "era_outpost") populationName = "colonists";

		// for buildings adding pop
		let population = Object.keys(data.staticResources?.resources||{}).find(x => x.includes(populationName))
		population = data.staticResources?.resources[population];

		// for buildings requiring pop
		if (population === undefined) {
			population = Object.keys(data.requirements?.cost?.resources||{}).find(x => x.includes(populationName))
			population = data.requirements?.cost?.resources[populationName]*-1;
		}
		let diplomacy = data.staticResources?.resources?.diplomacy || 0;

		let building = {};
		if (FH.ActiveMap === "cultural_outpost")
			building = {
				name: data.name,
				type: data.type,
				entityId: data.asset_id,
				attributes: {
					population: population || 0,
					production: production || null,
					diplomacy: diplomacy
				}
			};
		else if (FH.ActiveMap === "era_outpost") {
			building = {
				name: data.name,
				type: data.type,
				entityId: data.asset_id,
				attributes: {
					population: population || 0,
					production: production || null
				}
			};
			console.log(building);
		}

		return building;
	},

	setStellarBuilding: (data) => {
		let production = data.components?.AllAge?.production?.options[0].products[0].playerResources.resources;
		if (data.available_products)
			production = data.available_products[0]?.product?.resources;

		let boosts = null;
		if (data.components?.AllAge?.boosts?.boosts[0].type)
			boosts = {[data.components?.AllAge?.boosts?.boosts[0].type]: data.components?.AllAge?.boosts?.boosts[0].value};

		let populationName = "stel_crew";
		let population = data.components?.AllAge?.staticResources?.resources?.resources[populationName];

		let building = {
			name: data.name,
			type: data.type || data.asset_id,
			entityId: data.asset_id,
			attributes: {
				boosts,
				population: population || 0,
				production: production || null
			}
		};

		return building;
	},


	showOutpostBuildings: () => {
		let buildings = Object.values(CityMap[FH.ActiveMap].data);

		let uniques = {};
		for (let b of buildings) {
			if (!uniques[b.cityentity_id]) 
				uniques[b.cityentity_id] = 1
			else 
				uniques[b.cityentity_id] += 1
		}

		let uniqueBuildings = [];
		for (let [id,count] of Object.entries(uniques)) {
			let building = CityMap.setOutpostBuilding(FH.Main.CityEntities[id]);
			building.count = count;
			uniqueBuildings.push(building);
		}

		uniqueBuildings.sort((a, b) => {
			if (a.entityId < b.entityId) return -1
			if (a.entityId > b.entityId) return 1
			return 0
		});

		let out = '<table class="foe-table allBuildings">'
		out += `<thead><tr>
			<th colspan="2">${FH.t('Boxes.CityMap.Building')}</th>
			<th class="population textright"></th>
			<th><span class="goods-sprite ${(FH.ActiveMap !== "era_outpost"?'diplomacy':'')}"></span></th>
			<th>${FH.t('Boxes.CityMap.Boosts')}</th></tr></thead>`
		out += "<tbody>"

		let totals = {
			diplomacy: 0,
			population: 0,
		};
		for (let building of uniqueBuildings) {
			if (building.type !== "impediment" && building.type !== "street" && building.type !== "off_grid") {				
				out += `<tr class="${building.type}"> 
					<td class="tdmin"><div class="building" data-original-title="${building.name}"> 
						<img src="${srcLinks.getBuilding(building.entityId)}">
					</div></td>
					<td class="tdmin">${(building.count>1?"x"+building.count:"")}</td>
					<td class="textright">${building.attributes.population}</td>
					<td class="textright">${(building.attributes.diplomacy && building.attributes.diplomacy>0?building.attributes.diplomacy:'')}</td>
					<td>`;
					if (building.attributes.production !== null) {
						for (let [prod, value] of Object.entries(building.attributes.production)) {
							out += srcLinks.icons(prod)+FH.HTML.Format(Math.round(value))+" ";
						}
					}
					if (building.attributes.boosts) {
						for (let [prod, value] of Object.entries(building.attributes.boosts)) {
							out += srcLinks.icons(prod)+FH.HTML.Format(Math.round(value))+"% ";
						}
					}
				out += `</td></tr>`;

				if (building.diplomacy>0) {
					totals.diplomacy += building.attributes.diplomacy*building.count;
				}
				totals.population += building.attributes.population*building.count;
			}
		}

		let meta = "";
		if (totals.diplomacy > 0) {
			meta += `<div class="metaSums p5 text-center">
				<i>${FH.t('Boxes.CityMap.QIHint')}</i><br/> 
				<span class="population"></span>${totals.population}
				<span class="goods-sprite diplomacy"></span>${totals.diplomacy}
			</div>`;
		}

		out += `</tbody></table>`;
		return meta + out;
	},


	setHeatMapData(buildings) {
		let rawData = new Map(), scaledData = new Map();
		let weighted = CityMap.ratingWeighted;
		let types = CityMap.ratingValues.filter(t => Productions.isRatingColumn(t) && (!weighted || Productions.Rating.Data[t].perTile > 0));
		let list = Object.values(buildings).filter(b => b.type !== 'street' && b.rating);
		if (!types.length || !list.length) return {rawData, scaledData};

		let key = (type => CityMap.ratingPerTile ? type + '-tile' : type);
		let val = (bldg, type) => parseFloat(bldg.rating[key(type)]) || 0;

		if (weighted) {
			for (let bldg of list) {
				let sum = 0;
				for (let type of types)
					sum += val(bldg, type) / Productions.Rating.Data[type].perTile;
				if (CityMap.ratingPerTile && CityMap.ratingModifiers)
					sum += (bldg.rating.scoreModifier || 0) / 100;
				rawData.set(bldg.id, sum);
			}
		}
		else {
			let average = {};
			for (let type of types) {
				let producers = list.map(bldg => val(bldg, type)).filter(v => v > 0);
				average[type] = producers.length ? producers.reduce((s, v) => s + v, 0) / producers.length : 0;
			}
			for (let bldg of list) {
				let sum = 0;
				for (let type of types)
					if (average[type] > 0) 
						sum += val(bldg, type) / average[type];
				rawData.set(bldg.id, sum / types.length);
			}
		}

		let max = Math.max(0, ...rawData.values()) || 1;
		let mid = weighted ? max / 2 : Math.min(1, max); // average mode: 1 = gray
		for (let [id, val] of rawData) {
			val = Math.max(0, val);
			scaledData.set(id, val <= mid ? 0.5 * val / mid : 0.5 + 0.5 * (val - mid) / ((max - mid) || 1));
		}

		return {rawData, scaledData};
	},


	applyHeatMap: () => {
		if (!CityMap.buildingData) return;

		CityMap.heatData = CityMap.setHeatMapData(CityMap.buildingData);
		let {rawData, scaledData} = CityMap.heatData;

		CityMap.find('#map-buildings .entity.heatmap').each(function () {
			let id = +this.dataset.id;
			let raw = rawData.get(id) || 0;
			this.style.setProperty('--intensity', scaledData.get(id) ?? 0);
			this.classList.toggle('heat-zero', raw === 0);
			this.dataset.heat = raw ? (CityMap.ratingWeighted ? Math.round(raw * 100) : raw.toFixed(2)) : '';
		});
	},

	// mode: 'normal' or 'efficiency'
	setMode: (mode) => {
		if (mode !== 'normal' && mode !== 'efficiency') mode = 'normal';
		CityMap.mode = mode;
		FH.Storage.setItem('CityMapMode', mode);

		let isEfficiency = (mode === 'efficiency');
		CityMap.find('#grid-outer').toggleClass('mode-efficiency', isEfficiency);
		CityMap.find('#sidebar')
			.toggleClass('viewmode-efficiency', isEfficiency)
			.toggleClass('viewmode-normal', !isEfficiency);

		CityMap.find('.viewmode-switcher .viewmode-name').text(isEfficiency
			? FH.t('Boxes.CityMap.ViewModeEfficiency')
			: FH.t('Boxes.CityMap.ViewModeNormal'));

		if (isEfficiency) CityMap.applyHeatMap();
	},


	// score modifiers only apply in weighted + per tile mode
	updateRatingControls: () => {
		let applicable = CityMap.ratingWeighted && CityMap.ratingPerTile;
		CityMap.find('#maprating-modifiers').prop('disabled', !applicable)
			.closest('label').css('opacity', applicable ? '' : '0.4');
	},


	ratingModeSidebar() {
		let o = `<div class="map-rating">
			<div class="bbd py5">
			<label for="maprating-mode-efficiency"><input type="radio" name="maprating-mode" value="efficiency" id="maprating-mode-efficiency"${!CityMap.ratingWeighted ? ' checked' : ''} /> ${FH.t('Boxes.CityMap.ViewRatingEfficiency')}</label>
			<label for="maprating-mode-weighted"><input type="radio" name="maprating-mode" value="weighted" id="maprating-mode-weighted"${CityMap.ratingWeighted ? ' checked' : ''} /> ${FH.t('Boxes.CityMap.ViewRatingWeighted')} <i class="info-tip" data-original-title="${FH.t('Boxes.CityMap.ViewRatingWeightedExplainer')}">i</i></label>
			<label for="maprating-pertile" class="pertile"><input type="checkbox" id="maprating-pertile"${CityMap.ratingPerTile ? ' checked' : ''} /> ${FH.t('Boxes.ProductionsRating.ShowValuesPerTile')}</label>
			</div>
			<div class="bbd">`;
			
		if (!Productions.Rating.Data) Productions.Rating.load();

		for (let rating of Object.keys(Productions.Rating.Data)) {
			if (!Productions.isRatingColumn(rating)) continue;
			let checked = CityMap.ratingValues.includes(rating) ? ' checked' : '';
			o += `<label for="maprating-${rating}"><input type="checkbox" data-rating value="${rating}" id="maprating-${rating}"${checked} /> <span class="resicon ${rating}"></span> ${Productions.GetTypeName(rating)}</label>`;
		}
		o += `</div><em class="py5">${FH.t('Boxes.CityMap.ViewModeEfficiencyExplainer')}</em></div>`;
		return o;
	},


	SetMapBuildings: async (Data = null)=> {
		if (FH.ActiveMap === "cultural_outpost" || FH.ActiveMap === "era_outpost" || FH.ActiveMap === "guild_raids" || FH.ActiveMap === "stellar_city") {
			CityMap.SetOutpostBuildings();
			return;
		}

		let cssPosition = JSON.parse(FH.Storage.getItem('CityMapViewOffset'))||null;
		if (cssPosition) {
			let key = Object.keys(cssPosition).find(x => x == [FH.ActiveMap+'_'+CityMap.map.view]);
			if (key) {
				$('#grid-outer').css({
					'top': cssPosition[key].top+'px',
					'left': cssPosition[key].left+'px'
				});
			}
		}

		let ActiveId = $('#grid-outer').find('.highlighted').data('entityid') || null;

		$('#grid-outer').find('.map-bg').remove();
		$('#grid-outer').find('.entity').remove();

		CityMap.BuildGrid();

		let MinX = 0,
			MinY = 0,
			MaxX = 91,
			MaxY = 91;

		CityMap.metrics = {
			buildings: 0,
			qiBuildings: 0,
			qiArea: 0,
			gbgBuildings: 0,
			gbgArea: 0,
			geBuildings: 0,
			geArea: 0,
			ascendableBuildings: 0,
			ascendableBuildingsArea: 0,
			decayedBuildings: 0,
			decayedBuildingsArea: 0,
			eraBehindBuildings: 0,
			erasBehindBuildings: 0,
			fspDisabledBuildings: 0,
			fspDisabledBuildingsArea: 0,
			roadlessBuildings: 0,
			roadlessBuildingsArea: 0,
			connectedBuildings: 0,
			connectedBuildingsArea: 0,
			limitedBuildings: 0,
			limitedBuildingsArea: 0,
			roads: 0,
			roadsArea: 0,
			greatBuildings: 0,
			area: 0,
			areaOccupied: 0,
			areaAvailable: 0,
			buildingAreas: [],
			buildingTypes: []
		}
		let StreetsNeeded = 0;

		let buildingData;
		if (FH.ActiveMap === 'OtherPlayer')
			buildingData = CityBuildings.createBuildings(Object.values(CityMap.OtherPlayer.mapData))
		else
			buildingData = CityBuildings.createBuildings(Object.values(FH.Main.CityMapData))

		// find highest rating in all buildings, do not include roads
		let buildingsWithoutStreets = Object.values(buildingData).filter((x) => x.type !== "street");
		let buildingRatings = Object.values(buildingsWithoutStreets).map((x) => parseInt(x.rating.totalScore *100));
		buildingRatings.sort((a, b) => {
			if (a < b) return -1
			if (a > b) return 1
			return 0
		});
		let rating10 = buildingRatings[parseInt(buildingRatings.length/10)];
		let rating20 = buildingRatings[parseInt(buildingRatings.length/5)];
		let rating30 = buildingRatings[parseInt(buildingRatings.length/3)];

		let unlockedAreas = (FH.ActiveMap === 'OtherPlayer' ? CityMap.OtherPlayer.unlockedAreas : CityMap.Main.unlockedAreas);

		CityMap.buildingData = buildingData;

		// create building elements
		for (const building of Object.values(buildingData)) {
			if (building.coords.x < MinX || building.coords.x > MaxX || building.coords.y < MinY || building.coords.y > MaxY || building.type.includes('hub_')) continue;

			let x = (building.coords.x === undefined ? 0 : parseInt((building.coords.x * CityMap.map.gridSize))),
			y = (building.coords.y === undefined ? 0 : parseInt((building.coords.y * CityMap.map.gridSize))),
			xsize = (building.size.width * CityMap.map.gridSize),
			ysize = (building.size.length * CityMap.map.gridSize)

			let noStreet = (building.needsStreet === 0 ? ' noStreet' : ''),
				isLimited = (building.isLimited ? ' isLimited' : ''),
				fromQI = (building.entityId.includes("_GR") ? ' fromQI' : ''),
				fromGBG = (building.entityId.includes("_GBG") ? ' fromGBG' : ''),
				canAscend = (await CityBuildings.canAscend(building.entityId) ? ' ascendable' : ''),
				isDecayed = (building.state.isDecayed ? ' decayed' : ''),
				isNotPolivated = (building.state.isPolivated === false ? ' notPolivated' : ''),
				isFspDisabled = (building.isInstantFinishDisabled ? ' fspDisabled' : '');

			let isCollectable = '';
			if (building.state.name == "collectable") {
				isCollectable = ' collectable';
			}
			let rating = (building.rating?.totalScore*100 <= (rating10) ? ' rating10' : 
						(building.rating?.totalScore*100 <= (rating20) ? ' rating20' :	
						(building.rating?.totalScore*100 <= (rating30) ? ' rating30' : '')));
			
			let f = $('<span '+ FH.Main.Allies.tooltip(building.id) + '/>')
				.css({
					width: xsize + 'em',
					height: ysize + 'em',
					left: x + 'em',
					top: y + 'em'
				})
				.attr({
					'data-id': building.id,
					'data-callback_tt':'building',
					'data-era': building.eraName,
					'data-size': building.size.length + 'x' + building.size.width,
					'data-title': building.name,
					'data-meta_id': building.entityId
				})
				.addClass('entity helperTT ' + building.type + rating + noStreet + isNotPolivated + isCollectable + canAscend + isDecayed + isFspDisabled + isLimited + fromQI + fromGBG);

			if (building.type !== 'street')
				f.addClass('heatmap');

			// collect metrics for sidebar
			let isFixed = CityMap.FixedBuildingTypes.includes(building.type);
			if (building.type === "street") {
				CityMap.metrics.roads++;
				CityMap.metrics.roadsArea += building.size.width * building.size.length;
			}
			else if (!isFixed) {
				CityMap.metrics.buildings++;
				if (building.needsStreet === 0) {
					CityMap.metrics.roadlessBuildings++;
					CityMap.metrics.roadlessBuildingsArea += building.size.width * building.size.length;
				}
				else if (building.needsStreet !== 0 && building.state.connected) {
					CityMap.metrics.connectedBuildings++;
					CityMap.metrics.connectedBuildingsArea += building.size.width * building.size.length;
				}

				if (canAscend !== '') {
					CityMap.metrics.ascendableBuildings++;
					CityMap.metrics.ascendableBuildingsArea += building.size.width * building.size.length;
				}
				if (building.isInstantFinishDisabled) {
					CityMap.metrics.fspDisabledBuildings++;
					CityMap.metrics.fspDisabledBuildingsArea += building.size.width * building.size.length;
				}
				if (building.state.isDecayed) {
					CityMap.metrics.decayedBuildings++;
					CityMap.metrics.decayedBuildingsArea += building.size.width * building.size.length;
				}
				else if (building.isLimited) {
					CityMap.metrics.limitedBuildings++;
					CityMap.metrics.limitedBuildingsArea += building.size.width * building.size.length;
				}
				if (building.entityId.includes("_GR")) {
					CityMap.metrics.qiBuildings++;
					CityMap.metrics.qiArea += building.size.width * building.size.length;
				}
				else if (building.entityId.includes("_GBG")) {
					CityMap.metrics.gbgBuildings++;
					CityMap.metrics.gbgArea += building.size.width * building.size.length;
				}
				else if (building.entityId.includes("_Expedition")) {
					CityMap.metrics.geBuildings++;
					CityMap.metrics.geArea += building.size.width * building.size.length;
				}
			}

			CityMap.metrics.areaOccupied += (building.size.width * building.size.length);
			if (!isFixed) {
				if (!CityMap.metrics.buildingAreas[building.type])
					CityMap.metrics.buildingAreas[building.type] = 0;
				CityMap.metrics.buildingAreas[building.type] += (building.size.width * building.size.length);
				if (!CityMap.metrics.buildingTypes[building.type])
					CityMap.metrics.buildingTypes[building.type] = 0;
				CityMap.metrics.buildingTypes[building.type]++;
			}
			CityMap.metrics.area = ((unlockedAreas?.length || 1) -1) * 16 + 256; // x + (4*4) + 16*16
			CityMap.metrics.areaAvailable = CityMap.metrics.area - CityMap.metrics.areaOccupied;
			StreetsNeeded += (building.state.connected && building.type !== "street" ? parseFloat(Math.min(building.size.width, building.size.length)) * building.needsStreet / 2 : 0)

			// highlights for older buildings
			if (building.eraName) {
				let era = Technologies.Eras[building.eraName];
				let currentEraID = FH.ActiveMap === 'OtherPlayer'
					? Technologies.Eras[CityMap.OtherPlayer.eraName] : FH.CurrentEraID;
				let currentEraName = FH.ActiveMap === 'OtherPlayer' ? CityMap.OtherPlayer.eraName : FH.CurrentEra;
			
				if (building.type !== "greatbuilding" && era !== 0) {
					f.addClass('oldBuildings');
					let eraDiff = currentEraID - era;
					
					switch(eraDiff) {
						case 0: {
							if (!building.autoUpgrade && !building.entityId.includes(currentEraName))
							CityMap.metrics.eraBehindBuildings++;
							break;
						}
						case 1: {
							f.addClass('older-1');
							if (!building.entityId.includes(Technologies.EraNames[currentEraID-1])) CityMap.metrics.erasBehindBuildings++;
							break;
						}
						case 2:{
							f.addClass('older-2');
							if (!building.entityId.includes(Technologies.EraNames[currentEraID-2])) CityMap.metrics.erasBehindBuildings++;
							break;
						}
						case 3:{
							f.addClass('older-3');
							if (!building.entityId.includes(Technologies.EraNames[currentEraID-3])) CityMap.metrics.erasBehindBuildings++;
							break;
						}
						default: {
							f.addClass('too-old');
							if (building.type !== "street" && building.entityId.includes("MultiAge")) CityMap.metrics.erasBehindBuildings++;
							break;
						}
					}
				}
			}

			// size changed, activate again
			if (ActiveId !== null && ActiveId === building.id) {
				f.addClass('highlighted');
			}

			$('#map-buildings').append( f );
		}

		let StreetsUsed = CityMap.metrics.buildingAreas['street'] | 0;
		CityMap.EfficiencyFactor = StreetsNeeded / StreetsUsed;

		CityMap.initGridDrag();
		CityMap.getAreas();
		CityMap.setMode(CityMap.mode);

		$('#grid-outer [data-original-title]').tooltip({
			container: 'body',
			html: true,
		});
	},


	getAreas: ()=>{
		let unlockedAreas = (FH.ActiveMap === 'OtherPlayer' ? CityMap.OtherPlayer.unlockedAreas : CityMap.Main.unlockedAreas);
		let total = (((unlockedAreas?.length || 1) -1) * 16) + 256, // x + (4*4) + 16*16
			occupied = CityMap.metrics.areaOccupied,
			txtFree = (total - occupied);

		if( $('#area-state').length === 0 ) {
			let aW = $('<div id="area-state" />');
			let aS = $('<div id="map-stats" />');

			aW.append( $('<div class="building-count-area" />'))
				.append( $('<p class="too-old-legends" />').hide() );
			aS.append( $('<div class="building-stats" />') );

			aW.prepend(aS)
			// switcher label + viewmode-* classes are set by CityMap.setMode()
			CityMap.find('#sidebar')
				.append(aW)
				.append(CityMap.ratingModeSidebar())
				.addClass(FH.ActiveMap);
			CityMap.find('.map-rating [data-original-title]').tooltip({container: 'body', html: true});
			CityMap.updateRatingControls();
		}


		CityMap.find('.building-stats').html(
			'<img src="'+srcLinks.get(`/shared/gui/constructionmenu/icon_expansion.png`,true)+'" />'+
			'<span data-original-title="'+FH.t('Boxes.CityMap.FreeArea')+'">' + txtFree + 
			'</span> / <span data-original-title="'+FH.t('Boxes.CityMap.WholeArea')+'">' + total + '</span>').addClass('text-right');

		let sortedBldTypes = [];
		for(let x in CityMap.metrics.buildingTypes) sortedBldTypes.push([x, CityMap.metrics.buildingTypes[x]]);
		sortedBldTypes.sort((a, b) => a[1] - b[1]);
		sortedBldTypes.reverse();

		let areaStats = [];
		areaStats.push(`<p class="text-center"><b>${CityMap.metrics.buildings} ${FH.t('Boxes.CityMap.BuildingsAmount')}</b></p>`);
		areaStats.push('<ul>');
		for(let x in sortedBldTypes) {
			if(!sortedBldTypes.hasOwnProperty(x)) break;

			let type = sortedBldTypes[x][0];

			let TypeName = FH.t('Boxes.CityMap.' + type)
			const count = sortedBldTypes[x][1];
			const pct = parseFloat(100*count/CityMap.metrics.buildings).toFixed(1);

			let str = `<span data-original-title="${pct}%"><span class="square ${type}"></span>${count}x ${TypeName}</span> <span><img src="${srcLinks.get(`/shared/gui/constructionmenu/icon_expansion.png`,true)}" />${CityMap.metrics.buildingAreas[type]}</span>`;

			if (type === 'street') {
				str = `<span data-original-title="${pct}%"><span class="square ${type}"></span>${count}x ${TypeName}</span> <small class="street-eff">${FH.HTML.Format(Math.round(CityMap.EfficiencyFactor * 10000) / 100)}% ${FH.t('General.Efficiency')}</small>`;
			}
			str = `<li>${str}</li>`;
			areaStats.push(str);
		}
		areaStats.push('</ul>');

		areaStats.push(`<b>${FH.t('Boxes.CityMap.Highlight')}</b>`)
		areaStats.push('<ul class="highlight-map">' +
			((CityMap.metrics.roadlessBuildings > 0) ? 
				`<li data-original-title="${FH.t('Boxes.CityMap.roadless')}, ${parseFloat(100*CityMap.metrics.roadlessBuildings/CityMap.metrics.buildings).toFixed(1)}%">
				<label class="clickable" for="highlightNoStreetBuildings">
					<input type="checkbox" id="highlightNoStreetBuildings" onclick="CityMap.highlightNoStreetBuildings()" />
					<img src="${srcLinks.get(`/shared/gui/buffbar/buffbar_icon_buff_unconnected.png`,true)}" />${CityMap.metrics.roadlessBuildings}
				</label>
				<img src="${srcLinks.get(`/shared/gui/constructionmenu/icon_expansion.png`,true)}" />${CityMap.metrics.roadlessBuildingsArea}</li>` : ``) +
			((CityMap.metrics.gbgBuildings > 0) ? 
				`<li data-original-title="${FH.t('Boxes.CityMap.buildingFromGBG')}, ${parseFloat(100*CityMap.metrics.gbgBuildings/CityMap.metrics.buildings).toFixed(1)}%">
				<label class="clickable" for="highlightGBGBuildings">
					<input type="checkbox" id="highlightGBGBuildings" onclick="CityMap.highlightGBGBuildings()" />
					<img src="${srcLinks.get(`/cash_shop/gui/cash_shop_icon_navi_gbg_selected.png`,true)}" />${CityMap.metrics.gbgBuildings} 
				</label>
				<span><img src="${srcLinks.get(`/shared/gui/constructionmenu/icon_expansion.png`,true)}" />${CityMap.metrics.gbgArea}</span></li>` : ``) +
			((CityMap.metrics.qiBuildings > 0) ? 
				`<li onClick="CityMap.highlightQIBuildings()" class="clickable" data-original-title="${FH.t('Boxes.CityMap.buildingFromQI')}, ${parseFloat(100*CityMap.metrics.qiBuildings/CityMap.metrics.buildings).toFixed(1)}%">
				<label class="clickable" for="highlightQIBuildings">
					<input type="checkbox" id="highlightQIBuildings" onclick="CityMap.highlightQIBuildings()" />
					<img src="${srcLinks.get(`/guild_raids/windows/guild_raids_guild_raid_emblem.png`,true)}" />${CityMap.metrics.qiBuildings} 
				</label>
				<span><img src="${srcLinks.get(`/shared/gui/constructionmenu/icon_expansion.png`,true)}" />${CityMap.metrics.qiArea}</span></li>` : ``) + 
			
			((CityMap.metrics.limitedBuildings > 0) ? 
				`<li data-original-title="${FH.t('Boxes.CityMap.limited')}, ${parseFloat(100*CityMap.metrics.limitedBuildings/CityMap.metrics.buildings).toFixed(1)}%">
				<label class="clickable" for="highlightLimitedBuildings">
					<input type="checkbox" id="highlightLimitedBuildings" onclick="CityMap.highlightLimitedBuildings()" />
					<img src="${srcLinks.get(`/shared/gui/upgrade/upgrade_icon_limited_building.png`,true)}" />${CityMap.metrics.limitedBuildings}
				</label>
				<span><img src="${srcLinks.get(`/shared/gui/constructionmenu/icon_expansion.png`,true)}" />${CityMap.metrics.limitedBuildingsArea}</span></li>` : ``) +
				
			((CityMap.metrics.ascendableBuildings > 0) ? 
				`<li data-original-title="${FH.t('Boxes.CityMap.ShowAscendableBuildings')}, ${parseFloat(100*CityMap.metrics.ascendableBuildings/CityMap.metrics.buildings).toFixed(1)}%">
				<label class="clickable" for="highlightAscendableBuildings">
					<input type="checkbox" id="highlightAscendableBuildings" onclick="CityMap.highlightAscendableBuildings()" />
					<img src="${srcLinks.get(`/shared/icons/limited_building_upgrade.png`,true)}" />${CityMap.metrics.ascendableBuildings}
				</label>
				<span><img src="${srcLinks.get(`/shared/gui/constructionmenu/icon_expansion.png`,true)}" />${CityMap.metrics.ascendableBuildingsArea }</span></li>` : ``) +
			
			((CityMap.metrics.decayedBuildings > 0) ?
				`<li data-original-title="${FH.t('Boxes.CityMap.ShowDecayedBuildings')}, ${parseFloat(100*CityMap.metrics.decayedBuildings/CityMap.metrics.buildings).toFixed(1)}%">
				<label class="clickable" for="highlightDecayedBuildings">
					<input type="checkbox" id="highlightDecayedBuildings" onclick="CityMap.highlightDecayedBuildings()" />
					<img src="${srcLinks.get(`/shared/icons/limited_building_downgrade.png`,true)}" />${CityMap.metrics.decayedBuildings}
				</label>
				<span><img src="${srcLinks.get(`/shared/gui/constructionmenu/icon_expansion.png`,true)}" />${CityMap.metrics.decayedBuildingsArea}</span></li>` : ``) +
			
			((CityMap.metrics.fspDisabledBuildings > 0) ? 
				`<li data-original-title="${FH.t('Boxes.CityMap.ShowFspDisabledBuildings')}, ${parseFloat(100*CityMap.metrics.fspDisabledBuildings/CityMap.metrics.buildings).toFixed(1)}%">
				<label class="clickable" for="highlightFspDisabledBuildings">
					<input type="checkbox" id="highlightFspDisabledBuildings" onclick="CityMap.highlightFspDisabledBuildings()" />
					<img src="${srcLinks.get(`/shared/icons/icon_fsp_disabled.png`,true)}" />${CityMap.metrics.fspDisabledBuildings}
				</label>
				<span><img src="${srcLinks.get(`/shared/gui/constructionmenu/icon_expansion.png`,true)}" />${CityMap.metrics.fspDisabledBuildingsArea}</span></li>` : ``)
		);

		areaStats.push(`<div class="text-right my-5"><button class="btn btn-mid" onclick="CityMap.buildingGroupList()">${FH.t('Boxes.CityMap.BuildingsList')}</button></div>`);

		areaStats.push('<li class="ratings clickable">')
			areaStats.push(`<label for="show-worst-buildings"><input type="checkbox" id="show-worst-buildings" onclick="CityMap.highlightWorstBuildings()" /> ${FH.t('Boxes.CityMap.ShowWorstBuildings')}</label>`)
			if (FH.ActiveMap !== 'OtherPlayer') 
				areaStats.push('<span onclick="Productions.ShowRating()" class="clickable"></span>')
		areaStats.push('</li>')

		if (FH.ActiveMap !== 'OtherPlayer') {
			areaStats.push(`<li class="clickable"><label for="highlightNotPolivatedBuildings"><input type="checkbox" id="highlightNotPolivatedBuildings" onclick="CityMap.highlightNotPolivatedBuildings()"> ${FH.t('Boxes.CityMap.HighlightNotPolivatedBuildings')}</label></li>`);
			areaStats.push(`<li class="clickable"><label for="highlightCollectableBuildings"><input type="checkbox" id="highlightCollectableBuildings" onclick="CityMap.highlightCollectableBuildings()"> ${FH.t('Boxes.CityMap.HighlightCollectableBuildings')}</label></li>`);
		}

		areaStats.push(`<li class="clickable"><label for="highlight-old-buildings"><input type="checkbox" id="highlight-old-buildings" onclick="CityMap.highlightOldBuildings()"> ${FH.t('Boxes.CityMap.HighlightOldBuildings')}</label></li>`);

		areaStats.push('</ul>');

		// let cityEfficiency = parseFloat(CityMap.metrics.connectedBuildingsArea / CityMap.metrics.roadsArea * 100).toFixed(0);
		// areaStats.push('<p data-original-title="'+FH.t('Boxes.CityMap.CityGridScoreText')+'" class="text-center"><b>'+FH.t('Boxes.CityMap.CityGridScore')+':</b> '+cityEfficiency+'</p>');

		CityMap.find('.building-count-area').html(areaStats.join('')).promise().done(function() {
			CityMap.find('.building-count-area ul.highlight-map li').click(function(){
				$(this).toggleClass('active');
			})
			$('.building-count-area [data-original-title]').tooltip();
		});
		
		let legends = [];
		
		legends.push(`<p><span class="older-1 diagonal"></span> ${$('#map-container .older-1').length} ${FH.t('Boxes.CityMap.OlderThan1Era')}<br>
					<span class="older-2 diagonal"></span> ${$('#map-container .older-2').length} ${FH.t('Boxes.CityMap.OlderThan2Era')}<br>
					<span class="older-3 diagonal"></span> ${$('#map-container .older-3').length} ${FH.t('Boxes.CityMap.OlderThan3Era')}<br>
					<span class="too-old diagonal"></span> ${$('#map-container .too-old').length} ${FH.t('Boxes.CityMap.OlderThan4Era')}</p>`);

		legends.push(`<b>${FH.t('Boxes.CityMap.NextEraRenovation')}</b><br>
			<img src="${srcLinks.get(`/shared/icons/one_up_kit.png`,true)}" /> 
			${CityMap.metrics.eraBehindBuildings}<br>
			<img src="${srcLinks.get(`/shared/icons/renovation_kit.png`,true)}" /> 
			${CityMap.metrics.erasBehindBuildings}`
		);

		CityMap.find('.too-old-legends').html(legends.join(''));
	},


	hashCode: (str)=>{
		return str.split('').reduce((prevHash, currVal) => (((prevHash << 5) - prevHash) + currVal.charCodeAt(0))|0, 0);
	},


	highlightOldBuildings: ()=> {
		CityMap.find('.oldBuildings').toggleClass('diagonal');
		CityMap.find('.too-old-legends').slideToggle();
	},

	highlightNotPolivatedBuildings: ()=> {
		$('#map-buildings').toggleClass('transparent');
	},

	highlightCollectableBuildings: ()=> {
		$('#grid-outer').toggleClass('desaturated');
	},

	highlightNoStreetBuildings: ()=> {
		CityMap.find('.noStreet').toggleClass('highlight');
	},

	highlightAscendableBuildings: ()=> {
		CityMap.find('.ascendable').toggleClass('highlight2');
	},

	hoverHighlightBuilding: (id, show) => {
		$('#grid-outer').toggleClass('desaturate', show);
		CityMap.find(`.entity[data-id="${id}"]`).toggleClass('highlighted', show);
	},

	highlightDecayedBuildings: ()=> {
		CityMap.find('.decayed').toggleClass('highlight3');
	},

	highlightFspDisabledBuildings: ()=> {
		CityMap.find('.fspDisabled').toggleClass('highlight5');
	},

	highlightLimitedBuildings: ()=> {
		$('#grid-outer').toggleClass('showLimited');
	},

	highlightGBGBuildings: ()=> {
		$('#grid-outer').toggleClass('showGBG');
	},

	highlightQIBuildings: ()=> {
		$('#grid-outer').toggleClass('showQI');
	},

	highlightWorstBuildings: ()=> {
		CityMap.find('.rating10').toggleClass('highlight4');
		CityMap.find('.rating20').toggleClass('highlight4');
		CityMap.find('.rating30').toggleClass('highlight4');
	},

	buildingGroupList: async (type = 'limited') => {
		let categories = [
			{ id: 'limited', title: FH.t('Boxes.CityMap.limited'), icon: '/shared/gui/upgrade/upgrade_icon_limited_building.png', filter: b => b.isLimited && !b.state.isDecayed },
			{ id: 'ascendable', title: FH.t('Boxes.CityMap.ShowAscendableBuildings'), icon: '/shared/icons/limited_building_upgrade.png', filter: b => CityBuildings.canAscend(b.entityId) },
			{ id: 'decayed', title: FH.t('Boxes.CityMap.ShowDecayedBuildings'), icon: '/shared/icons/limited_building_downgrade.png', filter: b => b.state.isDecayed },
			{ id: 'fspDisabled', title: FH.t('Boxes.CityMap.ShowFspDisabledBuildings'), icon: '/shared/icons/icon_fsp_disabled.png', filter: b => b.isInstantFinishDisabled },
			{ id: 'gbg', title: FH.t('Boxes.CityMap.buildingFromGBG'), icon: '/cash_shop/gui/cash_shop_icon_navi_gbg_selected.png', filter: b => !b.entityId.includes('_GR') && b.entityId.includes('_GBG') },
			{ id: 'qi', title: FH.t('Boxes.CityMap.buildingFromQI'), icon: '/guild_raids/windows/guild_raids_guild_raid_emblem.png', filter: b => b.entityId.includes('_GR') },
			{ id: 'roadless', title: FH.t('Boxes.CityMap.roadless'), icon: '/shared/gui/buffbar/buffbar_icon_buff_unconnected.png', filter: b => b.needsStreet === 0 },
			{ id: 'all', title: FH.t('General.Buildings'), label: FH.t('General.Everything'), filter: () => true },
		];

		let ownCity = FH.ActiveMap !== 'OtherPlayer';
		let listBuildings = Object.values(CityMap.buildingData).filter(b => b.type !== 'street' && !CityMap.FixedBuildingTypes.includes(b.type));

		for (let c of categories) {
			c.buildings = [];
			for (let building of listBuildings)
				if (await c.filter(building))
					c.buildings.push(building);
		}
		categories = categories.filter(c => c.id === 'all' || c.buildings.length > 0);

		let category = categories.find(c => c.id === type) || categories[0];
		type = category.id;

		let buildings = category.buildings;
		let showDecay = ownCity && type === 'limited';
		let showInventory = ownCity && (type === 'limited' || type === 'ascendable');
		let ascendingMap = (type === 'ascendable' ? await CityMap.AscendingBuildings : {});
		let InventoryBuildings = {};

		if (showInventory) {
			let ascendedIds = (type === 'ascendable' ? buildings.map(b => ascendingMap[b.entityId]).filter(Boolean) : null);
			InventoryBuildings = Productions.InventoryBuildings = Kits.BuildingsFromInventory(ascendedIds);
		}

		if (type === 'limited')
			buildings.sort((a, b) => a.state.decayTime - b.state.decayTime);
		else
			buildings.sort((a, b) => a.name.localeCompare(b.name));

		if ($('#citymapExtra').length === 0)
			FH.HTML.Box({
				id: 'citymapExtra',
				title: category.title,
				dragdrop: true,
				auto_close: true,
				resize: true,
				popout: true
			});

		$('#citymapExtra .title').text(category.title);
		FH.HTML.clearTooltips();

		let nameFilter = $('#citymapExtraBody .nameFilter').val() || '';
		let output = [];

		output.push(`<div class="tabs dark-bg"><ul class="horizontal clickable">`);
		for (let c of categories) {
			let label = c.icon ? `<img src="${srcLinks.get(c.icon, true)}" /> ${c.buildings.length}` : c.label;
			output.push(`<li class="${c.id === type ? 'active' : ''}" data-original-title="${c.title}" onclick="CityMap.buildingGroupList('${c.id}')"><span>${label}</span></li>`);
		}
		output.push(`</ul>
			<input type="search" class="nameFilter" placeholder="${FH.t('Boxes.CityMap.FilterBuildings')}" />
		</div>`);

		let existingAlerts = new Set();
		if (showDecay) {
			let alerts = await FH.Alerts.getAll();
			existingAlerts = new Set((alerts || []).map(a => a.data.title + '|' + a.data.expires));
		}

		output.push(`<table class="foe-table text-smaller"><thead><tr>
		<th>${FH.t('Boxes.CityMap.Building')}</th>`);
		if (showInventory)
			output.push(`<th class="text-right tdmin">${FH.t('General.Inventory')}</th>`);
		if (showDecay)
			output.push(`<th colspan="2" class="text-center tdmin">${FH.t('Boxes.CityMap.DecaysIn')}</th>`);
		output.push(`</tr></thead><tbody>`);

		for (let building of buildings) {
			output.push(`<tr data-name="${building.name.toLowerCase().replace(/"/g, '&quot;')}" onmouseenter="CityMap.hoverHighlightBuilding(${building.id}, true)" onmouseleave="CityMap.hoverHighlightBuilding(${building.id}, false)">`);
			let inventoryId = (type === 'ascendable' ? ascendingMap[building.entityId] : building.entityId);

			output.push(`<td>${building.name}</td>`);

			if (showInventory) {
				output.push(`<td class="text-right wsnw">`);
				if (type === 'ascendable' && inventoryId && InventoryBuildings[inventoryId])
					output.push(` <span class="upgrades helperTT" data-meta_id="${inventoryId}" data-callback_tt="building" data-era="${building.eraName==="AllAge"?"":building.eraName}"><span class="ascended"></span></span>`);
				if (inventoryId && InventoryBuildings[inventoryId]?.amount > 0)
					output.push(`<b data-callback_tt="InventoryKits" data-id="${inventoryId}" class="helperTT inventoryAmount">${InventoryBuildings[inventoryId].amount}x</b>`);
				output.push(`</td>`);
			}
			if (showDecay) {
				output.push(`<td class="wsnw text-right">${moment.unix(building.state.decayTime).fromNow()}</td><td class="text-right">`);
				if (building.state.decayTime > moment().unix()) {
					let isActive = existingAlerts.has(building.name + '|' + building.state.decayTime * 1000) ? ' deletealertbutton' : '';
					output.push(`<span class="btn btn-slim limitedAlert${isActive} alertbutton" onclick="CityMap.toggleLimitedAlert(this, ${building.id})"></span>`);
				}
				output.push(`</td>`);
			}
			output.push(`</tr>`);
		}
		output.push(`</tbody></table>`);

		$('#citymapExtraBody').html(output.join(''));
		$('#citymapExtraBody .tabs [data-original-title]').tooltip({ container: 'body' });
		let rows = $('#citymapExtraBody .foe-table tbody tr');
		$('#citymapExtraBody .nameFilter').val(nameFilter).on('input', function () {
			let term = this.value.toLowerCase();
			rows.each(function () {
				this.style.display = this.dataset.name.includes(term) ? '' : 'none';
			});
		}).trigger('input');
	},


	/**
	 * Creates (or removes, if already set) an alert for the moment a limited building decays.
	 *
	 * @param {HTMLElement} el - the clicked button
	 * @param {number} buildingId - the city map id of the limited building
	 */
	toggleLimitedAlert: async (el, buildingId) => {
		let building = FH.Main.CityBuildingsData[buildingId];
		if (!building?.state?.decayTime) return;

		let btn = $(el);
		let title = building.name;
		let expires = building.state.decayTime * 1000;

		// always check the stored alerts, so a stale button state can never create duplicates
		let existing = ((await FH.Alerts.getAll()) || [])
			.filter(a => a.data.title === title && a.data.expires === expires);

		if (existing.length > 0) {
			await Promise.all(existing.map(a => FH.Alerts.delete(a.id)));
			btn.removeClass('deletealertbutton');
			return;
		}

		await FH.Alerts.add({
			title: title,
			body: FH.t('Boxes.CityMap.limited'),
			expires: expires,
			repeat: -1,
			persistent: true,
		});
		btn.addClass('deletealertbutton');
	},


	copyMetaInfos: () => {
        let data = {};
        switch (FH.ActiveMap) {
            case 'guild_raids':
                data.CityMapData = CityMap.removeDoubleUnderscoreKeys(CityMap.guild_raids.data);
                data.UnlockedAreas = CityMap.removeDoubleUnderscoreKeys(CityMap.guild_raids.areas);
                break;
            default:
                data.CityMapData = CityMap.removeDoubleUnderscoreKeys(FH.Main.CityMapData);
                data.UnlockedAreas = CityMap.removeDoubleUnderscoreKeys(CityMap.Main.unlockedAreas);
				data.CityEntities = CityMap.removeDoubleUnderscoreKeys(FH.Main.CityEntities);
                break;
        }
        data.CityEntities = CityMap.removeDoubleUnderscoreKeys(FH.Main.CityEntities);

        FH.helper.str.copyToClipboard(
            JSON.stringify(data)
        ).then(() => {
            FH.HTML.ShowToastMsg({
                head: FH.t('Boxes.CityMap.ToastHeadCopyData'),
                text: FH.t('Boxes.CityMap.ToastBodyCopyData'),
                type: 'info',
                hideAfter: 4000,
            })
        });
	},


	openPlanner: () => {
		let region = String(FH.World).replace(/\d+$/, '') || 'unknown';
		let data = { region };

		data.playerName = FH.Player.Name;
		data.boostData  = null; // todo
		data.currentEra = FH.CurrentEra;

		switch (FH.ActiveMap) {
			case 'guild_raids':
				data.CityMapData   = CityMap.removeDoubleUnderscoreKeys(CityMap.guild_raids.data);
				data.UnlockedAreas = CityMap.removeDoubleUnderscoreKeys(CityMap.guild_raids.areas);
				break;
			case 'OtherPlayer':
				data.playerName 	= CityMap.OtherPlayer.name;
				data.currentEra		= CityMap.OtherPlayer.eraName;
				data.CityMapData 	= CityMap.removeDoubleUnderscoreKeys(CityMap.OtherPlayer.mapDataRaw);
				data.UnlockedAreas	= CityMap.removeDoubleUnderscoreKeys(CityMap.OtherPlayer.unlockedAreas);
				data.BlockedAreas	= CityMap.removeDoubleUnderscoreKeys(CityMap.Main.blockedAreas);
				break;
			default:
				data.CityMapData   = CityMap.removeDoubleUnderscoreKeys(FH.Main.CityMapData);
				data.UnlockedAreas = CityMap.removeDoubleUnderscoreKeys(CityMap.Main.unlockedAreas);
				data.BlockedAreas  = CityMap.removeDoubleUnderscoreKeys(CityMap.Main.blockedAreas);
				break;
		}

		for (let id in data.CityMapData) {
			if (!Object.prototype.hasOwnProperty.call(data.CityMapData, id)) continue;
			let building = data.CityMapData[id];
			try {
				let eraId = CityMap.GetBuildingEra(building);
				building.era = Technologies.EraNames[eraId] || data.currentEra || null;
			} catch (e) {
				building.era = data.currentEra || null;
			}
		}

		FH.Main.sendExtMessage({
			type: 'storeData',
			key: 'foe_planner_pending',
			data: data
		}).catch(err => console.error('openPlanner: failed to hand off data', err));
	},


	GetBuildingSize: (CityMapEntity) => {
		let CityEntity = FH.Main.CityEntities[CityMapEntity['cityentity_id']];

		let Ret = {};

		Ret['is_connected'] = (CityMapEntity['state']?.__class__ !== 'UnconnectedState' && CityMapEntity['state']?.pausedAt === undefined && CityMapEntity['state']?.pausedState === undefined);

		if (CityEntity['requirements']) {
			Ret['xsize'] = CityEntity['width'];
			Ret['ysize'] = CityEntity['length'];

			if (!['street','main_building'].includes(CityEntity['type'])) {
				Ret['streets_required'] = CityEntity['requirements']['street_connection_level'] | 0;
			}
			else {
				Ret['streets_required'] = 0;
			}
		}
		else {
			let Size = CityEntity?.components?.AllAge?.placement?.size;

			Ret['xsize'] = Size?.x || 0;
			Ret['ysize'] = Size?.y || 0;
			Ret['streets_required'] = CityEntity?.components?.AllAge?.streetConnectionRequirement?.requiredLevel | 0;
		}

		Ret['building_area'] = Ret['xsize'] * Ret['ysize'];
		Ret['street_area'] = (Ret['is_connected'] ? parseFloat(Math.min(Ret['xsize'], Ret['ysize'])) * Ret['streets_required'] / 2 : 0);
		Ret['total_area'] = Ret['building_area'] + Ret['street_area'];

		return Ret;
	},


	filterBuildings: (string) => {
		let spans = $('span.entity');
		let isEntitySearch = string.startsWith("_");
		let searchString = string;

		if (!isEntitySearch && /[0-9]+x[0-9]*/.test(searchString)) {
			searchString = "," + searchString;
		}
		let filter = searchString.toLowerCase();

		for (let sp of spans) {
			let title = ($(sp).attr('data-title') + "," + $(sp).attr('data-size')).toLowerCase();
			let entityId = ($(sp).attr('data-meta_id') || '').toLowerCase();

			if (isEntitySearch && entityId.includes(filter.slice(1))) {
				$(sp).addClass('highlighted');
			} else if (!isEntitySearch && filter !== "" && title.includes(filter)) {
				$(sp).addClass('highlighted');
			} else {
				$(sp).removeClass('highlighted');
			}
		}

		$('#grid-outer').addClass('desaturate');
		if (string === '') {
			$('#grid-outer').removeClass('desaturate');
		}
		let buildingcounter = $('#grid-outer .highlighted').length;
		if (buildingcounter !== 0)
			$('#citymap-wrapper .mapTopRight .mapFilterCounter').text(buildingcounter + 'x');
		else
			$('#citymap-wrapper .mapTopRight .mapFilterCounter').text('');
	},


	/**
	 * @returns {number|string} - The era id for the building
	 */
	GetBuildingEra: (CityMapEntity) => {
		let CityEntity = FH.Main.CityEntities[CityMapEntity['cityentity_id']];

		// Great building
		if (CityEntity['type'] === 'greatbuilding') {
			return FH.CurrentEraID;
		}
		// AllAge
		else if (CityMapEntity['cityentity_id'].indexOf("AllAge") > -1) {
			return FH.CurrentEraID;
		}
		// Multi era
		else if (CityMapEntity['level']) {
			return CityMapEntity['level'] + 1;
		}
		// new format
		else if (CityEntity?.components?.AllAge?.era?.era) {
			return Technologies.Eras[CityEntity.components.AllAge.era.era];
		}
		// Zeitalter suchen
		else {
			let regExString = new RegExp("(?:_)((.[\\s\\S]*))(?:_)", "ig"),
				testEra = regExString.exec(CityMapEntity['cityentity_id']);

			if (testEra && testEra.length > 1) {
				let era = Technologies.Eras[testEra[1]];

				// AllAge => Current era
				if (era === 0) {
					era = FH.CurrentEraID;
				}
				return era;
			}
			else {
				return FH.CurrentEraID;
			}
		}
	},


	/**
	 * Removes all keys from an object that start with "__class__" or "__enum__", including keys in nested objects or arrays.
	 *
	 * @param {Object|Array} obj - The object or array to process. Non-object or null values are returned as-is.
	 * @return {Object|Array} A new object or array with the specified keys removed, preserving the structure of the input.
	 */
	removeDoubleUnderscoreKeys (obj) {
		if (typeof obj !== 'object' || obj === null) {
			return obj; // Only process objects/arrays
		}

		if (Array.isArray(obj)) {
			return obj.map(item => CityMap.removeDoubleUnderscoreKeys(item)); // Process arrays recursively
		}

		const newObj = {};

		for (const key in obj) {
			if (!Object.prototype.hasOwnProperty.call(obj, key)) continue;

			const value = obj[key];

			// Remove any keys that start with "__class__" or "__enum__"
			if (key.startsWith('__class__') || key.startsWith('__enum__')) {
				continue;
			}

			// Keep everything else, but apply the rule recursively to nested structures
			newObj[key] = CityMap.removeDoubleUnderscoreKeys(value);
		}

		return newObj;
	},
};


// // // // // // // // // // // // //
// Data for FH.Main.CityBuildingsData
// // // // // // // // // // // // //
let CityBuildings = {
	
	setPopulation: (metaData, data, era) => {
		let population = 0
		let eraId = Technologies.InnoEras[era]
		
		if (metaData.__class__ !== "GenericCityEntity") { // not a generic building
			if (metaData.entity_levels.length > 0) {  // special building
				if (metaData.entity_levels[eraId].required_population)
					return metaData.entity_levels[eraId].required_population * -1		// needs population, e.g. military
				else if (metaData.entity_levels[eraId].provided_population)
					return metaData.entity_levels[eraId].provided_population			// provides population, e.g. residential
			}
			else if (metaData.requirements) {
				if (metaData.requirements.cost) {
					if (metaData.type === "decoration")
						return 0
					else if (metaData.type === "greatbuilding") {
						let gbPopulation = (data.bonuses || []).filter(b => b.type === "population").reduce((sum, b) => sum + (b.value || 0), 0)
						if (gbPopulation)
							return gbPopulation
					}

					return metaData.requirements.cost.resources.population * -1
				}
			}
		}
		else { // generic building
			if (metaData.components[era]) { // (time) limited buildings lose their era data after expiring
				let staticResources = metaData.components[era].staticResources;
				if (staticResources) {
					population = staticResources.resources.resources.population;
					return population;
				}
			}
		}
		return population
	},

	
	setHappiness(metaData, data, era) {
		let happiness = 0
		let eraId = Technologies.InnoEras[era]
		let isPolivated = CityBuildings.setPolivation(data, metaData)

		if (metaData.__class__ !== "GenericCityEntity") {
			if (metaData.entity_levels.length > 0) { // special building
				if (metaData.entity_levels[eraId].provided_happiness)
					return (data?.state?.__class__ === "PolishedState" ? metaData.entity_levels[eraId].provided_happiness*2 : metaData.entity_levels[eraId].provided_happiness)
				return happiness
			}
			else if (metaData.type === "greatbuilding") { // great building, e.g. Alcatraz
				return (data.bonuses || []).filter(b => b.type === "happiness").reduce((sum, b) => sum + (b.value || 0), 0)
			}
			else if (metaData.provided_happiness) { // decorations etc.
				return (isPolivated ? metaData.provided_happiness*2 : metaData.provided_happiness)
			}
			else 
				return happiness
		}
		else { // generic building
			if (metaData.components[era]) {
				let bHappiness = metaData.components[era].happiness
				if (bHappiness) {
					return (bHappiness.provided ? bHappiness.provided : happiness)
				}
				return happiness
			}
			else if (metaData.components.AllAge) {
				let bHappiness = metaData.components.AllAge.happiness
				if (bHappiness) {
					if (isPolivated) 
						return (bHappiness.provided ? bHappiness.provided*2 : happiness)
					else
						return (bHappiness.provided ? bHappiness.provided : happiness)
				}
				return happiness
			}
		}
	},
	
	
	setPolivation(data, metaData) {
		let isPolivationable = false;
		let isPolishable = false;

		if (typeof metaData === "string")
			metaData = FH.Main.CityEntities[metaData];

		metaData.abilities.forEach(ability => {
			if (ability.__class__ === "MotivatableAbility")
				isPolivationable = true
			else if (ability.__class__ === "PolishableAbility") {
				isPolivationable = true
				isPolishable = true
			}
		})
		if (metaData.__class__ === "GenericCityEntity")
			isPolivationable = (metaData.components.AllAge.socialInteraction !== undefined)
		
		if (isPolivationable) {
			if (metaData.__class__ !== "GenericCityEntity") {
				if (data?.state?.boosted)
					return data?.state?.boosted;
				else if (data?.state?.is_motivated) 
					return true;
				else if (isPolishable) { // decorations etc.
					if (data?.state?.next_state_transition_in) 
						return true
				}
				return false
			}
			else { // generic buildings
				if (data?.state?.socialInteractionStartedAt > 0 && data?.state?.socialInteractionId === "polish") {
					if (data?.state?.socialInteractionStartedAt + 43200 - parseInt(Date.now()/1000) < 0)
						return false
					return true
				}
				else if (data?.state?.socialInteractionStartedAt > 0 && data?.state?.socialInteractionId === "motivate") 
					return true
				else
					return false
			}
		}
		return undefined
	},

	
	setPolivationable(metaData) {
		let isPolivationable = false
		metaData.abilities.forEach(ability => {
			if (ability.__class__ === "MotivatableAbility")
				isPolivationable = true
			else if (ability.__class__ === "PolishableAbility") {
				isPolivationable = true
			}
		})
		if (metaData.__class__ === "GenericCityEntity")
			isPolivationable = (metaData.components.AllAge.socialInteraction !== undefined)
		return isPolivationable
	},
	
	
	setChainBuilding(metaData) {
		let chainId = undefined;
		let type = null, x = 0, y = 0;
		if (metaData.__class__ === "GenericCityEntity") {
			chainId = metaData.components?.AllAge?.chain?.chainId;
			type = (metaData.components?.AllAge?.chain?.config?.__class__ === "ChainStartConfig" ? "start" : "link");
			// currently all chains only have ONE side where you can attach builidings (except mughals main building and hippodrome tracks)
			x = metaData.components?.AllAge?.chain?.linkPositions[0].topLeftPoint.x || 0;
			y = metaData.components?.AllAge?.chain?.linkPositions[0].topLeftPoint.y || 0;
		}
		else {
			metaData.abilities.forEach(ability => {
				if (ability.chainId) {
					chainId = ability.chainId
					type = (ability.__class__ === "ChainStartAbility" ? "start" : "link");
					// currently all chains only have ONE side where you can attach builidings (except mughals main building and hippodrome tracks)
					x = ability.linkPositions[0].topLeftPoint.x || 0;
					y = ability.linkPositions[0].topLeftPoint.y || 0;
				}
			});
		}
		if (chainId !== undefined)
			return { name: chainId, type: type, chainPosX: x, chainPosY: y }
	},

	
	createChainedBuilding(allLinkedBuildings = []) {
		let chainedBuilding = allLinkedBuildings[0]; // first building is the start building

		for (let link of allLinkedBuildings) {
			if (link.chainBuilding.type === "start") continue;
			chainedBuilding.size.width = chainedBuilding.size.width + (link.coords.x !== chainedBuilding.coords.x ? link.size.width : 0);
			chainedBuilding.size.length = chainedBuilding.size.length + (link.coords.y !== chainedBuilding.coords.y ? link.size.length : 0);
			chainedBuilding.happiness += link.happiness;

			if (link.boosts !== undefined) 
				chainedBuilding.boosts = [...chainedBuilding.boosts || [], ...link.boosts];
			if (link.production !== undefined && link.production !== false) {
				chainedBuilding.production = [...chainedBuilding.production, ...link.production];
			}
			link.chainBuilding.type = "linked";
		}
		if (allLinkedBuildings.length > 1) {
			chainedBuilding.name = chainedBuilding.name + " +" + (allLinkedBuildings.length-1);
		}
		chainedBuilding.rating = Productions.rateBuilding(chainedBuilding);
		return chainedBuilding;
	},
	
	
	setSetBuilding(metaData) {
		let setId = undefined
		metaData.abilities.forEach(ability => {
			if (ability.setId)
				setId = ability.setId
		});
		if (setId !== undefined)
			return { name: setId }
	},
	
	
	setSize(metaData) {
		let size = { width: 0, length: 0 }
		if (metaData.length)
			size = { width: metaData.width, length: metaData.length }
		else {
			size.width = metaData.components.AllAge.placement.size.x
			size.length = metaData.components.AllAge.placement.size.y
		}
		return size
	},

	
	setBuildingBoosts(metaData, data, era) {
		let eraName = (era === 'AllAge' ? 'BronzeAge' : era) // for some reason Watchtower Level 2 (example) has an era list even though the boost is the same everywhere. thx inno
		let boosts = []
		let isSet = this.setSetBuilding(metaData)
		let isChain = this.setChainBuilding(metaData)
		if (metaData.__class__ !== "GenericCityEntity") {
			metaData.abilities.forEach(ability => {
				if (ability.boostHints) {
					ability.boostHints.forEach(abilityBoost => {
						if (abilityBoost.boostHintEraMap[eraName] !== undefined) { // has different boosts for different eras
							// example data: targetedFeature: "all", type: [], value: 11
							let boost = {
								feature: abilityBoost.boostHintEraMap[eraName].targetedFeature,
								type: Boosts.Mapper[abilityBoost.boostHintEraMap[eraName].type] || [abilityBoost.boostHintEraMap[eraName].type],
								value: abilityBoost.boostHintEraMap[eraName].value
							}
							boosts.push(boost)
						}
						else { // if only AllAge boost
							let boost = {
								feature: abilityBoost.boostHintEraMap.AllAge.targetedFeature,
								type: Boosts.Mapper[abilityBoost.boostHintEraMap.AllAge.type] || [abilityBoost.boostHintEraMap.AllAge.type],
								value: abilityBoost.boostHintEraMap.AllAge.value
							}
							boosts.push(boost)
						}
					})
				}
				if ((isSet !== undefined && ability.__class__ === "BonusOnSetAdjacencyAbility") || (isChain !== undefined && ability.__class__ === "ChainLinkAbility")) {
					for (let i = 0; i < ability.bonuses.length; i++) {
						const bonus = ability.bonuses[i];
						if (bonus.boost.length === 0) continue;
						
						if (bonus.boost[eraName]) {
							let boost = {
								feature: bonus.boost[eraName].targetedFeature,
								type: Boosts.Mapper[bonus.boost[eraName].type] || [bonus.boost[eraName].type],
								value: bonus.boost[eraName].value,
								needsLink: true,
								requiredLinks: i + 1
							}
							boosts.push(boost)
						}
						else if (bonus.boost.AllAge) {
							let boost = {
								feature: bonus.boost.AllAge.targetedFeature,
								type: Boosts.Mapper[bonus.boost.AllAge.type] || [bonus.boost.AllAge.type],
								value: bonus.boost.AllAge.value,
								needsLink: true,
								requiredLinks: i + 1
							}
							boosts.push(boost)
						}
					}
				}
			})
			if (metaData.type === "greatbuilding") {
				for (const bonus of (data.bonuses || [])) {
					if (bonus.bonusCategory?.value === "productionBonus") continue;
					if (bonus.type === "happiness" || bonus.type === "population") continue;
					boosts.push({
						feature: bonus.targetedFeature || "all",
						type: Boosts.Mapper[bonus.type] || [bonus.type],
						value: bonus.value || 0,
						isMultiplier: bonus.isBonusMultiplier === true
					})
				}
			}
			else if (metaData.id.includes("CastleSystem") && !this.isOtherPlayerEntity(data)) {
				for (let castleBoost of (Boosts?.CastleSystem || [])) {
					let boost = {
						feature: "all",
						type: Boosts.Mapper[castleBoost.type] || [castleBoost.type],
						value: castleBoost.value
					}
					boosts.push(boost)
				}
			}
		}
		else {
			if (metaData.components[era]?.boosts) {
				metaData.components[era].boosts.boosts.forEach(abilityBoost => {
					let boost = {
						feature: abilityBoost.targetedFeature,
						type: Boosts.Mapper[abilityBoost.type] || [abilityBoost.type],
						value: abilityBoost.value,
					};
					boosts.push(boost);
				})
			}
			let allAgeBoosts = metaData.components.AllAge?.boosts;
			if (metaData.components.AllAge?.chain?.config?.__class__ !== "ChainStartConfig" && isChain)
				allAgeBoosts = metaData.components.AllAge.chain?.config?.bonuses[0];
			if (allAgeBoosts) {
				allAgeBoosts.boosts.forEach(abilityBoost => {
					let boost = {
						feature: abilityBoost.targetedFeature,
						type: Boosts.Mapper[abilityBoost.type] || [abilityBoost.type],
						value: abilityBoost.value,
					};
					boosts.push(boost);
				})
			}
		}
		let allyStats = (!this.isOtherPlayerEntity(data) ? FH.Main.Allies.getProd(data.id||0) : null);
		if (allyStats?.currentLevel?.boosts||allyStats?.boosts) {
			(allyStats?.currentLevel?.boosts||allyStats?.boosts||[]).forEach(abilityBoost => {
				if (!abilityBoost) return;
				let boost = {
					feature: abilityBoost.targetedFeature,
					type: Boosts.Mapper[abilityBoost.type] || [abilityBoost.type],
					value: abilityBoost.value,
					fromAlly: true,
				};
				boosts.push(boost);
			});
		}
		
		if (boosts.length > 0)
			return boosts
		return undefined
	},

	
	setState(data) { 	
		if ((data?.state?.__class__ === "IdleState" && !data?.cityentity_id?.includes("CastleSystem")) || data?.state?.__class__ === undefined)
			return "idle"
		else if (data.state.__class__ === "ProductionFinishedState")
			return "collectable"
		else if (data.state.__class__ === "PlunderedState" )
			return "plundered"
		else if (data.cityentity_id.includes("CastleSystem"))
			return "producing"
		return "producing"
	},
	
	
	isSpecialBuilding(metaData) { 	
		if (metaData.__class__ === "GenericCityEntity")
			return true // generic buildings are always special
		return metaData.is_special
	},
	
	// returns 0 when no street is required OR 1 or 2
	needsStreet(metaData) {	
		let needsStreet = metaData.requirements?.street_connection_level
		if (needsStreet === undefined) {
			metaData.abilities.forEach(ability => {
				if (ability.__class__ === "StreetConnectionRequirementComponent")
					needsStreet = 1
			});
			if (metaData.components?.AllAge?.streetConnectionRequirement !== undefined)
				needsStreet = metaData.components.AllAge.streetConnectionRequirement.requiredLevel
		}
		return (needsStreet === undefined ? 0 : needsStreet)
	},

	
	setStateTimes(data) {	
		let state = this.setState(data)
		
		if (state === "producing") {
			if (data.cityentity_id.includes("CastleSystem") && !this.isOtherPlayerEntity(data)) {
				return { at: Castle.Chest.dailyRewardCollectionAvailableAt, in: Castle.Chest.dailyRewardCollectionAvailableAt - parseInt(Date.now()/1000) }
			}
			return { at: data?.state?.next_state_transition_at, in: data?.state?.next_state_transition_in }
		}
		else if (state === "collectable")
			return { at: moment().unix(), in: 0 }
		return { at: undefined, in: undefined };
	},
	
	
	isExpiredBuilding(data) {	
		if (data.type === "generic_building")
			if (data.decayedFromCityEntityId !== undefined)
				return true;
		return false;
	},
	
	
	isLimitedBuilding(metaData) {	
		if (metaData.components?.AllAge?.limited !== undefined) {
			if (metaData.components?.AllAge?.limited.config.expireTime !== undefined)
				return metaData.components.AllAge.limited.config.expireTime
			if (metaData.components?.AllAge?.limited.config.collectionAmount !== undefined)
				return metaData.components.AllAge.limited.config.collectionAmount
		}
		return false
	},

	
	isBoostableBuilding(metaData) {	
		if (metaData.type === 'greatbuilding' || metaData.type === 'main_building') {
			return false
		}
		else if (metaData.id.includes('CastleSystem')) {
			return false
		}
		// wishingwell types
		else if (metaData.id.includes("L_AllAge_EasterBonus1") || metaData.id.includes("L_AllAge_Expedition16") || metaData.id.includes("L_AllAge_ShahBonus17")) {
			return false
		}
		return true
	},
	
	
	setDecayTime(data) {	
		if (data.type === "generic_building")
			if (data?.state?.decaysAt !== undefined) 
				return data?.state?.decaysAt;
		return null;
	},

	
	setConnection(metaData, data) {	
		if (typeof metaData === "string")
			metaData = FH.Main.CityEntities[metaData];

		let connected = (this.needsStreet(metaData, data) === 0)
		if (!connected) 
			connected = (data?.connected >= 1)
		return connected
	},
	
	
	hasLinks(building, connectedBuildings = [], dirX = 0, dirY = 0) {	
		connectedBuildings.push(building);
		
		if (building.chainBuilding?.type === "start") {
			dirX = building?.chainBuilding?.chainPosX !== 0 ? parseInt(building?.chainBuilding?.chainPosX / Math.abs(building?.chainBuilding?.chainPosX)) : 0 // e.g. (-3/3) || 0
			dirY = building?.chainBuilding?.chainPosY !== 0 ? parseInt(building?.chainBuilding?.chainPosY / Math.abs(building?.chainBuilding?.chainPosY)) : 0
		}
		let x = building.coords.x + dirX;
		let y = building.coords.y + dirY;

		let nextBuilding = CityBuildings.getBuildingByCoords(x, y);
		let x1 = x + dirX;
		let y1 = y + dirY;
		while (nextBuilding === undefined) {
			nextBuilding = CityBuildings.getBuildingByCoords(x1, y1);
			x1 += dirX;
			y1 += dirY;
			if (x1 < 0 || y1 < 0 || x1 > 92 || y1 > 92) break; // min and max of current map
		}

		if (x < 0 || x < 0 || y > 92 || y > 92) return connectedBuildings; // min and max of current map
		else {
			if (nextBuilding === undefined || nextBuilding.chainBuilding === undefined || nextBuilding.chainBuilding?.name !== building.chainBuilding.name || nextBuilding.chainBuilding?.type === "start")
				return connectedBuildings;

			return this.hasLinks(nextBuilding, connectedBuildings, dirX, dirY);
		}
	},

	
	isLinked(building, x = 0, y = 0) {	
		if (typeof building?.chainBuilding?.chainPosX === 'number') {
			let posX = building?.chainBuilding?.chainPosX
			let posY = building?.chainBuilding?.chainPosY
			let xNeg = posX > 0 ? -1 : 1
			let yNeg = posY > 0 ? -1 : 1
			let x1 = (posX !== 0 ? posX / Math.abs(posX) : 0) - x*xNeg
			let y1 = (posY !== 0 ? posY / Math.abs(posY) : 0) - y*yNeg

			let prevBuilding = CityBuildings.getBuildingByCoords(building?.coords?.x - x1, building?.coords?.y - y1)

			if (y1 < 0 || x1 < 0 || x1 > 91 || y1 > 91) return false // min and max of current map
			else {
				if (prevBuilding !== undefined) {
					if (prevBuilding.chainBuilding === undefined || prevBuilding.chainBuilding?.name !== building.chainBuilding.name) return false
					if (prevBuilding.chainBuilding?.name === building.chainBuilding.name && prevBuilding.chainBuilding?.type === ("linked" || "start")) {
						return true
					}
				}
				return this.isLinked(building, x1, y1)
			}
		}
	},


	findAdjacentSetBuildingByCoords(building) {
		let x = building.coords.x,
			y = building.coords.y,
			w = building.size.width,
			h = building.size.length,
			setName = building.setBuilding.name,
			adjacents = new Set(),
			allBuildings = Object.values(FH.Main.CityBuildingsData);

		const getB = (tx, ty) => {
			return allBuildings.find(b =>
				tx >= b.coords.x && tx < b.coords.x + b.size.width &&
				ty >= b.coords.y && ty < b.coords.y + b.size.length
			);
		};

		for (let i = 0; i < h; i++) {
			let bL = getB(x - 1, y + i);
			if (bL && bL.setBuilding?.name === setName && bL.id !== building.id) adjacents.add(bL.id);
			let bR = getB(x + w, y + i);
			if (bR && bR.setBuilding?.name === setName && bR.id !== building.id) adjacents.add(bR.id);
		}
		for (let i = 0; i < w; i++) {
			let bT = getB(x + i, y - 1);
			if (bT && bT.setBuilding?.name === setName && bT.id !== building.id) adjacents.add(bT.id);
			let bB = getB(x + i, y + h);
			if (bB && bB.setBuilding?.name === setName && bB.id !== building.id) adjacents.add(bB.id);
		}
		return Array.from(adjacents);
	},


	setAllProductions(metaData, data, era) {
		let productions = []
		if (metaData.__class__ !== "GenericCityEntity" && metaData.type !== "greatbuilding") {
			if (metaData.is_special) { // special building
				if (metaData.available_products !== undefined) { 
					// to do: to think about: should all goods production options be gathered here?
					if (Array.isArray(metaData.available_products))
						metaData.available_products.forEach(product => {
							if (product.name !== "Daily Bonus") return
							resource = {
								type: "resources", 
								needsMotivation: false,
								resources: product.product.resources
							}
							productions.push(resource)
						});
				}
				if (metaData.entity_levels[Technologies.InnoEras[era]] !== undefined) { // base money is here
					let money = metaData.entity_levels[Technologies.InnoEras[era]].produced_money
					if (money)
						productions.push({ type: 'resources', needsMotivation: false, resources: { money: money }, doubleWhenMotivated: this.setPolivationable(metaData)})
					let power = metaData.entity_levels[Technologies.InnoEras[era]].clan_power // hall of fame lvl 1
					if (power)
						productions.push({ type: 'guildResources', needsMotivation: false, resources: { clan_power: power }, doubleWhenMotivated: true})
				}
				metaData.abilities.forEach(ability => {
					let resource = this.setOldProductionResourceFromAbility(ability, era)
					
					if (Object.keys(resource.resources).length > 0) 
						productions.push(resource)
				})
				if (metaData.__class__ === "CityEntityRandomProductProductionBuilding") { // if weird old building, use current production
					productions = this.setCurrentProductions(data, metaData, era)
				}
			}
			if (metaData.type === "main_building" && !this.isOtherPlayerEntity(data)) {
				FH.Main.EmissaryService?.forEach(emissary => {
					let resource = {
						type: (emissary.bonus.type !== "unit" ? "resources" : emissary.bonus.type),
						needsMotivation: false,
						resources: (emissary.bonus.type === "unit" ? this.setUnitReward(emissary.bonus, true) : {[emissary.bonus.subType]: emissary.bonus.amount} )
					}
					productions.push(resource)
				})
				FH.Main.BonusService?.forEach(bonus => { // guild FP
					if (bonus.type === "daily_strategypoint") {
						let resource = {
							type: "resources",
							needsMotivation: false,
							resources: { strategy_points: bonus.value} 
						}
						productions.push(resource)
					}
				})
			}
			if (metaData.id.includes("CastleSystem") && !this.isOtherPlayerEntity(data)) { // add castle system stuff (level is only known for the own city)
				let currentLevel = Castle.curLevel
				era = FH.CurrentEra 
				if (Castle.Levels[(currentLevel-1)] !== undefined)
					Castle.Levels[(currentLevel-1)].dailyReward[era].rewards.forEach(reward => {
						let resources = {[reward.subType]: reward.amount} 
						if (reward.id.search("#") !== -1) { // "goods#random#CurrentEra#30" "goods#random#PreviousEra#15"
							let amount = reward.id.match(/\d+$/)[0]
							if (reward.id.search("goods") !== -1 && reward.id.search(FH.CurrentEra) !== -1)
								resources = { 'random_good_of_age': amount }
							else if (reward.id.search("goods") !== -1 && reward.id.search("PreviousEra") !== -1)
								resources = { 'random_good_of_previous_age': amount }
						}
						let resource = {
							type: "resources",
							needsMotivation: false,
							resources: resources
						}
						productions.push(resource)
					})
			}
			
			let isChain = this.setChainBuilding(metaData)
			
			if (isChain !== undefined) {
				for (const ability of metaData.abilities) {
					if (ability.__class__ === "ChainLinkAbility")
						for (const bonus of ability.bonuses) {
							if (bonus.revenue.length === 0) return
							else {
								if (bonus.revenue[Technologies.InnoEras[era]]) {
									let resource = {
										type: "resources", // currently there are no chains that give anything else
										needsMotivation: false,
										resources: bonus.revenue[Technologies.InnoEras[era]].resources
									}
									productions.push(resource)
								}
								else if (bonus.revenue.AllAge) {
									let resource = {
										type: "resources", // currently there are no chains that give anything else
										needsMotivation: false,
										resources: bonus.revenue.AllAge.resources
									}
									productions.push(resource)
								}
							}
						}
				}
			}

			if (productions?.length > 0) 
				return productions
			
			return false
		}
		else if (metaData.__class__ === "GenericCityEntity") {
			// fyi: generic_building supplies and coins are doubled when motivated if they do not need motivation
			let production = metaData.components[era]?.production || metaData.components.AllAge.production; // currently it is either allage or era, never both

			// attached chain buildings
			if (metaData.components.AllAge?.chain !== undefined && metaData.components.AllAge?.chain?.config?.__class__ !== "ChainStartConfig") {
				// resources are located here
				let chainProductions = metaData.components.AllAge?.chain?.config?.bonuses[0]?.productions;
				if (chainProductions !== undefined)
					for (const prod of chainProductions) {
						let resource = {
							type: "resources",
							needsMotivation: false,
							doubleWhenMotivated: false,
							resources: undefined,
						};
						// regular resources
						if (prod.playerResources?.resources !== undefined) {
							resource.resources = prod.playerResources?.resources;
						}
						// generic reward
						else if (prod.reward !== undefined) {
							let lookUp = metaData.components.AllAge?.lookup?.rewards[prod.reward.id];
							resource.resources = {
								id: prod.reward.id,
								name: lookUp?.name,
								amount: lookUp?.amount,
								type: lookUp?.type,
								subType: lookUp?.subType
							};
							resource.type = "genericReward";
						}
						productions.push(resource);
					}
				return productions || false;
			}

			if (production) {
				if (metaData.type === "production") { // production buildings do not have a default production
					for (let product of production.options) {
						let resource = {
							type: product.products[0].type,
							needsMotivation: product.products[0].onlyWhenMotivated || false,
							doubleWhenMotivated: true,
							resources: product.products[0].playerResources?.resources, // breaks if buildings with guild resources or multiple productions are added
							time: product.time
						}
						productions.push(resource)
					}
					return productions 
				} 
				production.options[0].products.forEach(product => {
					let resource = {
						type: product.type,
						needsMotivation: (product.onlyWhenMotivated === true),
						doubleWhenMotivated: false,
						resources: {}
					}
					if (product.type === "resources") {
						resource.resources = structuredClone(product.playerResources.resources);
						if (product.onlyWhenMotivated !== true)
							resource.doubleWhenMotivated = true;
						// make special goods their own type
						let specialGood = Object.keys(resource.resources).find(x => x.includes("special_good"));
						let resourceAmount = Object.keys(resource.resources).length;
						if (specialGood && resourceAmount === 1) 
							resource.type = "special_goods";
						else if (specialGood && resourceAmount > 1) {
							let special_good = {
								type: "special_goods",
								needsMotivation: resource.needsMotivation,
								doubleWhenMotivated: resource.doubleWhenMotivated,
								resources: {[specialGood]:resource.resources[specialGood]}
							}
							productions.push(special_good);
							delete resource.resources[specialGood];
						}
					}
					else if (product.type === "guildResources") {
						resource.resources = product.guildResources.resources
					}
					else if (product.type === "genericReward" || product.type === "blueprint") {
						resource.resources = this.setGenericReward(product, metaData, era);

						// genericReward can also return unit rewards or goods, change type
						let objectKey = (Object.keys(resource.resources).length === 1 ? Object.keys(resource.resources)[0] : null)
						if (objectKey?.includes('good')) {
							resource.type = "resources"
						}
						else if (objectKey !== null) {
							resource.type = "unit"
						}
					}
					else if (product.type === "unit") {
						resource.resources = this.setUnitReward(product)
					}
					else if (product.type === "random") {
						let rewards = [];
						if (product.products.length > 1) {
							product.products.forEach(reward => {
								if (reward.product.type === "genericReward") { // currently: everything but forge points
									let lookupData = metaData.components[era]?.lookup.rewards[reward.product.reward.id] || metaData.components.AllAge.lookup.rewards[reward.product.reward.id]
									let subType = lookupData.subType
									let amount = (lookupData.totalAmount || lookupData.amount)
									let type = (lookupData.type === "set" ? "consumable" : lookupData.type)

									if (reward.product.reward.id.search('good') !== -1 && reward.product.reward.id.search('fragment') === -1) {
										subType = Object.keys(this.setGoodsRewardFromGeneric(lookupData))[0];
										amount = Object.values(this.setGoodsRewardFromGeneric(lookupData))[0];
										type = "goods";
									}

									let name = this.setRewardNameFromLookupData(lookupData, metaData);
									let newReward = {
										id: reward.product.reward.id,
										name: name,
										type: type,
										subType: subType,
										amount: amount,
										dropChance: reward.dropChance,
									}
									rewards.push(newReward)
								}
								else if (reward.product.type === "resources") {
									if (reward.product.playerResources.resources.strategy_points !== undefined) { // FP
										let newReward = {
											id: null,
											type: "resources",
											name: FH.t('Boxes.OwnpartCalculator.OptionsFP'), // ugly
											subType: Object.keys(reward.product.playerResources.resources)[0],
											amount: reward.product.playerResources.resources.strategy_points,
											dropChance: reward.dropChance,
										}
										rewards.push(newReward)
									}
									else { // some goods, nextage are genericReward
										let type = Object.keys(reward.product.playerResources.resources)[0];
										type = type.includes("good") ? "goods" : "resources";
										let newReward = {
											id: Object.keys(reward.product.playerResources.resources)[0],
											type: type,
											name: FH.t('Boxes.BlueGalaxy.Goods'),
											subType: Object.keys(reward.product.playerResources.resources)[0],
											amount: Object.values(reward.product.playerResources.resources)[0],
											dropChance: reward.dropChance,
										}
										//console.log(metaData.name, reward.product, newReward)
										rewards.push(newReward)
									}
								}
							});
							resource.resources = rewards;
							resource.type = "random"
						}
					}
					else {
						console.log("setAllProductions() is missing an option for ",metaData.name)
					}
					productions.push(resource);
				});
			}
			if (productions.length > 0)
				return productions
			return false
		}
		else if (metaData.type === 'greatbuilding') {
			productions = this.setCurrentProductions(data, metaData, era)
			
			if (productions?.length > 0)
				return productions
			return false
		}
	},


	setCurrentProductions(data, metaData, era) {
		let productions = [];
		let state = CityBuildings.setState(data);

		if (typeof metaData === "string")
			metaData = FH.Main.CityEntities[metaData];

		if (state !== "idle") {
			if (metaData.__class__ !== "GenericCityEntity") {
				if (data.state.current_product) {
					const currentProducts = data.state.current_product.products || [data.state.current_product];
					for (const currentProduct of currentProducts) {
						if (currentProduct.guildProduct) {
							let production = {
								resources: currentProduct.guildProduct.resources,
								type: "guildResources",
							}
							productions.push(production)
						}
						if (currentProduct.clan_power) { // HoF
							let production = {
								resources: { clan_power: currentProduct.clan_power },
								type: "guildResources",
							}
							productions.push(production)
						}
						if (currentProduct.product) {
							if (currentProduct.product.resources) {
								let production = {
									resources: currentProduct.product.resources,
									type: "resources",
								}
								if (currentProduct.name === 'special_goods') { // space carrier
									production.type = "special_goods"
								}
								productions.push(production)
							}
						}
						if (currentProduct.goods) { // great buildings
							if (data.type === "greatbuilding") {
								if (currentProduct.name === "clan_goods" || currentProduct.name === "clan_goods_extended") {
									let resources = {}
									currentProduct.goods.forEach(good => {
										resources[good.good_id] = good.value
									})
									let production = {
										resources: resources,
										type: "guildResources",
									}
									productions.push(production)
								}
							}
						}
						if (currentProduct.name === 'penal_unit') { // alcatraz
							let production = {
								resources: {'random': parseFloat(currentProduct.amount)},
								type: "unit",
							}
							productions.push(production)
						}
					}
					if (data.state.is_motivated) {
						metaData.abilities.forEach(ability => { // random units are not in the data, they are in the metaData for some reason
							if (ability.__class__ === "RandomUnitOfAgeWhenMotivatedAbility") {
								let production = {
									resources: { "random": ability.amount },
									type: "unit",
								}
								productions.push(production)
							}
						})
					}
				}
				if (data.type === "main_building") {
					let prod = CityBuildings.setAllProductions(metaData, data, era)
					return prod
				}
			}
			else { // generic building
				if (data.state.productionOption) {
					data.state.productionOption.products.forEach(production => {
						let resource = {
							type: production.type,
							resources: {}
						}
						if (production.type === "resources") {
							resource.resources = production.playerResources.resources;
							
							if (FH.Goods.Data[Object.keys(production.playerResources?.resources||{})[0]]?.abilities?.specialResource?.type === "specialResource") {
								resource.type = "special_goods";
							}
						}
						else if (production.type === "guildResources")
							resource.resources = production.guildResources.resources
						else if (production.type === "unit") 
							resource.resources = this.setUnitReward(production)
						else if (production.type === "genericReward") {
							let reward = this.setGenericReward(production, metaData, era);
							resource.resources = reward;
							let objectKey = (Object.keys(resource.resources).length === 1 ? Object.keys(resource.resources)[0] : null)
							if (objectKey?.includes('good')) {
								resource.type = "resources"
							}
							else if (objectKey !== null) {
								resource.type = "unit"
							}
						}
						else
							console.log(metaData.name, "setCurrentProductions() production is missing")
						
						productions.push(resource)
					});
				}
			}
			if (productions.length > 0) {
				return productions
			}
		}
		if (data?.cityentity_id?.includes("CastleSystem")) {
			return this.setAllProductions(metaData, data, era)
		}
		return undefined
	},


	setGenericReward(product, metaData, era) {
		let amount = 0;
		let lookupData = false;

		let reward = {
			id: product.reward.id,
			name: '',
			type: '',
			subType: '',
			amount: amount, // amount can be undefined for blueprints or units if building is not motivated
			icon: ''
		}

		if (product.reward.amount) 
			amount = product.reward.amount;
		if (product.reward.totalAmount) 
			amount = product.reward.totalAmount;

		if (metaData.components[era]) {
			let lookupRewards = structuredClone(metaData.components[era].lookup?.rewards||{})
			if (metaData.components?.AllAge?.chain) {
				FH.Main.BuildingChains[metaData.components.AllAge.chain.chainId]?.cityEntityIds.forEach(chainBuilding => {
					Object.assign(lookupRewards, FH.Main.CityEntities[chainBuilding]?.components?.[era]?.lookup?.rewards||{})
				})
			}
			let setId = this.setSetBuilding(metaData)?.name;
			if (setId && FH.Main.BuildingSets[setId]) {
				FH.Main.BuildingSets[setId].buildings.forEach(setBuilding => {
					Object.assign(lookupRewards, FH.Main.CityEntities[setBuilding.cityEntityId]?.components?.[era]?.lookup?.rewards || FH.Main.CityEntities[setBuilding.cityEntityId]?.components?.AllAge?.lookup?.rewards || {})
				})
			}

			// 1. Try to find the reward in lookupRewards (either direct match or in a chest)
			lookupData = lookupRewards[product.reward.id];

			if (lookupData === undefined) {
				for (const key in lookupRewards) {
					if (lookupRewards[key].possible_rewards) {
						const found = lookupRewards[key].possible_rewards.find(p => p.reward.id === product.reward.id);
						if (found) {
							lookupData = found.reward;
							break;
						}
					}
				}
			}

			// 2. Type-specific handling and fallbacks
			if (product.reward.id.includes("blueprint")) {
				if (lookupData === undefined) {
					lookupData = Object.values(lookupRewards).find(r => r.id?.includes("blueprint"));
				}
			}
			else if (product.reward.type === "good") {
				if (lookupData === undefined) {
					lookupData = Object.values(lookupRewards).find(r => r.id?.includes("good"));
				}
			}
			else if (product.reward.id.includes('goods') && !/(fragment|rush)/.test(product.reward.id)) {
				// Handle generic goods (e.g. "current_era_goods") which might be hidden in a chest or need fallback icons
				if (lookupData === undefined) {
					lookupData = Object.values(lookupRewards).find(r => r.id?.includes('good') || r.iconAssetName?.includes('good'));
				}
				
				reward = {
					id: product.reward.id,
					name: lookupData?.name ? lookupData.name.replace(/^\d+\s*/, "") : product.reward.id,
					type: "resources",
					subType: "good",
					amount: lookupData?.totalAmount || lookupData?.amount || (product.reward.id.match(/\d+$/) ? parseInt(product.reward.id.match(/\d+$/)[0]) : 0),
					icon: lookupData?.iconAssetName
				};
				return this.setGoodsRewardFromGeneric(reward);
			}
			else if (product.flags?.length > 0) {
				for (let flag of product.flags)
					if (flag.includes('ally')) {
						lookupData = product.reward;
					}
			}

			// For all other cases, if we found lookupData, ensure amount is set
			if (lookupData) {
				amount = amount || lookupData.totalAmount || lookupData.amount;
			}
		}
		if (amount === 0 && lookupData) {
			amount = Number(lookupData.name?.replace(/^([+-]*[0-9]+?) .*/,"$1"));
			if (isNaN(amount)) amount = lookupData.amount;
		}

		let name = "";
		if (lookupData) {
			name = this.setRewardNameFromLookupData(lookupData, metaData);
		}
		else {
			console.log("setGenericReward() data missing for", metaData.name, metaData, product);
			name = "DEFINE NAME";
		}
		
		// units
		if (lookupData?.type === "chest" && lookupData.id.search("genb_random_") !== -1 && lookupData.id.search("fragment") === -1 || lookupData?.type === "unit"|| lookupData?.icon === "military") {
			if (product.flags?.length > 0) {
				for (let flag of product.flags)
					if (flag.includes('ally')) {
						product = product.reward;
					}
			}
			let units = this.setUnitReward(product);
			return units;
		}
		// wish fountain (AllProductions)
		else if (lookupData?.type === "chest" && lookupData.id.search("fragment") !== -1) {
			lookupData.type = "consumable"
		}
		// self aid kits have type set
		if (lookupData?.type === "set") {
			lookupData.type = "consumable"
			lookupData.subType = lookupData.rewards[0].subType
		}

		if (metaData.components?.AllAge?.chain === undefined || (metaData.components?.AllAge?.chain !== undefined && product.reward.subType !== "fragment"))
			reward = {
				id: product.reward.id,
				name: name,
				type: lookupData?.type || "consumable",
				subType: lookupData?.subType,
				amount: amount, // amount can be undefined for blueprints or units if building is not motivated
				icon: lookupData?.iconAssetName
		}
		// chain attachments with generic production need extra handling
		else {
			reward = {
				id: product.reward.id,
				name: product.reward.name,
				type: product.reward.type,
				subType: product.reward.subType,
				amount: product.reward.amount,
				icon: product.reward.iconAssetName
			}
		}

		if (reward.type === "good")
			return this.setGoodsRewardFromGeneric(reward)

		return reward;
	},


	setGoodsRewardFromGeneric(reward) {
		let amount = reward.amount

		if (reward.possible_rewards !== undefined) // random productions
			amount = parseInt(reward.id.split('#').reverse()[0]) // grab the amount from the id "goods#random#NextEra#508"

		let eraString = '' // current era needs nothing
		let typeString = 'random_good_' // random = one random good of the era

		if (reward.id.includes("NextEra") && !reward.id.includes("special_goods")) {
			eraString = 'next_'
		}
		else if (reward.id.includes("PreviousEra")) { // currently unused
			eraString = 'previous_'
		}
		else if (reward.id.includes("special_goods")) {
			eraString = 'any_'
			typeString = 'special_goods_'
		}

		if (reward.id.includes("each")) {
			typeString = 'all_goods_'
		}
		return {[typeString + 'of_' + eraString + 'age']: amount}
	},


	setUnitReward(product, isEmissary = false) {
		let amount, type;
		if (isEmissary) {
			amount = product.amount;
			if (product.id.search("#") !== -1) { // era_unit#light_melee#NextEra#1
				let prefix = "";
				if (product.id.search("NextEra") !== -1) 
					prefix = "next#";
				
				type = prefix + product.id.split("#")[1];
			}
			else 
				type = "random";
		}
		else if (product.type === 'genericReward') {
			let amountFromString = product.reward.id.match(/\d+$/)
			amount = parseInt(amountFromString ? amountFromString[0] : 1) 	// if its only one unit, there is no number in the string
			type = product.reward.id.replace("unit_","").replace(/\d+/,"") 	// grabs e.g. "heavy_melee" from unit_heavy_melee3 or rogue from unit_rogue3 
			if (type.search("random") !== -1) type = "random";
			if (product.reward.id.search("#") !== -1) { // era_unit#light_melee#NextEra#1
				let prefix = "";
				if (product.reward.id.search("NextEra") !== -1) 
					prefix = "next#";
				
				type = prefix + product.reward.id.split("#")[1];
			}
		}
		else if (product.type === 'unit') {
			amount = product.amount;
			type = product.unitTypeId;
			if (product.id !== undefined && product.id?.search("#") !== -1) { // era_unit#light_melee#NextEra#1
				let prefix = "";
				if (product.id?.search("NextEra") !== -1) 
					prefix = "next#";
				
				type = prefix + product.id?.split("#")[1];
			}
		}
		return { [type]: amount };
	},


	setRewardNameFromLookupData(lookupData, metaData) {
		let name = "";

		if (lookupData.subType === "fragment") 
			name = lookupData.assembledReward.name;
		else if (lookupData.__class__ === "GenericRewardSet") // this is a dirty workaround for trees of patience, because i lack patience
			name = lookupData.rewards[0]?.name;
		else if (lookupData.subType === "speedup_item" || lookupData.subType === "reward_item" || lookupData.subType === "boost_item" || lookupData.type === "forgepoint_package" || lookupData.type === "resource") 
			name = lookupData.name;
		else if (lookupData.type === "unit") { // -> (next_)light_melee
			if (lookupData.id.search("#") !== -1) { // era_unit#light_melee#NextEra#1
				let prefix = "";
				if (lookupData.id.search("NextEra") !== -1) 
					prefix = "next_";
				
				name = prefix + lookupData.id.split("#")[1];
			}
			else 
				name = lookupData.id.replace("unit_","").replace(/\d+/,"");
		}
		else if (lookupData.type === "blueprint")  // id: "blueprint#random#3"
			name = lookupData.name.replace(/^\+?\d+\s*/,"");
		else if (lookupData.type === "chest" && lookupData.id.includes("blueprint")) { // remove +20 from the name becuase the amount is in the amount
			name = lookupData.name.replace(/^\+?\d+\s*/,"");
		}
		else if (lookupData.type === "chest") { // chest can be: BP - see above, units, goods (next age)
			name = lookupData.name;
		}
		else if (lookupData.type === "consumable")
			name = lookupData.name;
		else if (lookupData.type === "good"){
			name = lookupData.name.replace(/^\+?\d+\s]*/,"");
		} else {
			console.log("setRewardNameFromLookupData(): undefined name from type", metaData.name, lookupData, lookupData.type, lookupData.subType)
		}
		return name;
	},


	setOldProductionResourceFromAbility(ability, era) {
		let resource = {
			type: 'resources',
			needsMotivation: (ability.__class__ === "AddResourcesAbility" || ability.__class__ === "AddResourcesWhenMotivatedAbility"),
			resources: {}
		}
		if (ability.__class__ === "AddResourcesToGuildTreasuryAbility")
			resource.type = 'guildResources'

		else if (ability.__class__ === "RandomUnitOfAgeWhenMotivatedAbility") {
			resource.resources = { random: ability.amount }
			resource.type = 'unit'
		}
		else if (ability.__class__ === "RandomChestRewardAbility") {
			resource.type = 'random'
			let rewards = []
			ability.rewards[era].possible_rewards.forEach(reward => {
				let amount = reward.reward.amount
				let type = reward.reward.subType
				if (reward.reward.type === "chest") {
					if (reward.reward.possible_rewards[0].reward.amount) 
						amount = reward.reward.possible_rewards[0].reward.amount
					type = "random_good_of_age" // duplicates, e.g. sunflower oil press
				}
				else if (reward.reward.type === "good") {
					amount = reward.reward.totalAmount
					type = "all_goods_of_age"
				}
				else if (reward.reward.type === "guild_goods") {
					amount = reward.reward.totalAmount
					type = "guild_goods"
				}

				let newReward = {
					id: reward.reward.id,
					name: (type.includes("good") ? reward.reward.name.replace(/^\d+\s*/,"") : reward.reward.name),
					type: type,
					amount: amount,
					dropChance: reward.drop_chance / 100, // the generic buildings data is 0.05 while this is 5
				}
				rewards.push(newReward)
			})
			resource.resources = rewards
		}

		let multiAgeProduct = {}
		let allAgeProduct = {}
		if (ability.additionalResources) {
			if (ability.additionalResources[era]) // MultiAge
				multiAgeProduct = ability.additionalResources[era]
			if (ability.additionalResources.AllAge)  // some buildings have only AllAge productions, some have additional AllAge productions
				allAgeProduct = ability.additionalResources.AllAge
		}

		// mash all resources into one thing
		if (Object.keys(multiAgeProduct).length > 0) 
			for (const [key, value] of Object.entries(multiAgeProduct.resources)) 
				resource.resources[key] = value
		if (Object.keys(allAgeProduct).length > 0) 
			for (const [key, value] of Object.entries(allAgeProduct.resources)) 
				resource.resources[key] = value

		return resource
	},


	getBuildingById(id) {
		return FH.Main.CityBuildingsData[id];
	},


	isOtherPlayerEntity(data) {
		if (data?.player_id && FH.Player?.ID) return data.player_id != FH.Player.ID;
		return FH.ActiveMap === 'OtherPlayer';
	},

	
	_coordIndex: null,
	getBuildingByCoords(x, y) {
		if (!this._coordIndex) {
			this._coordIndex = new Map();
			for (const b of Object.values(FH.Main.CityBuildingsData))
				this._coordIndex.set(b.coords.x + '|' + b.coords.y, b);
		}
		return this._coordIndex.get(x + '|' + y);
	},


	getBuildingGoodsByEra(current, building, boosted = false) {	
		let productions = (current ? building.state.production : building.production)
		let goods = {
			hasRandomProduction: false,
			eras: {}
		}
		

		if (productions) {
			let goodsBoost = 0;
			if (boosted && building.type !== "greatbuilding") // GB productions can not be boosted
				goodsBoost = Boosts.Sums.goods_production || 1;
			
			// only evaluate 1 day production for production buildings
			if (building.type === "production") {
				productions = [productions[productions.length-1]];
			}

			for (let production of productions) {
				if (production === undefined) continue;

				if (production.type === 'resources' || production.type === 'special_goods') {
					for (let resourceName of Object.keys(production.resources)) {
						if (resourceName === "money" || resourceName === "strategy_points" || resourceName === "supplies" || resourceName === "medals") continue;
						let good = FH.Goods.List.find(x => x.id === resourceName);
						let goodEra = Technologies.InnoEras[building.eraName];
						let isGood = false;

						if (good !== undefined) {
							goodEra = Technologies.InnoEras[good.era]
							resourceName = good.id;
							isGood = true;
						}
						else if (resourceName.includes('_special')) {
							isGood = false;
						}
						else if (resourceName.includes('random_good_of_') || resourceName.includes('all_goods_of_')) {
							isGood = true;
						}

						if (resourceName.includes('previous_age')) {
							goodEra = Technologies.getPreviousEraIdByCurrentEraName(building.eraName)
							isGood = true;
						}
						else if (resourceName.includes('next_age')) {
							goodEra = Technologies.getNextEraIdByCurrentEraName(building.eraName)
							isGood = true;
						}

						if (isGood) {
							let boostedExtra = Math.round(production.resources[resourceName]*goodsBoost/100)
							if (resourceName.includes('all_goods_of_')) 
								boostedExtra = Math.round(production.resources[resourceName]/5*goodsBoost/100)*5;
							
							if (goods.eras[goodEra] === undefined) 
								goods.eras[goodEra] = parseInt(production.resources[resourceName])+boostedExtra;
							else
								goods.eras[goodEra] += parseInt(production.resources[resourceName])+boostedExtra;
						}
					}
				}
				if (production.type === 'random') { // e.g. gentania windmill, eerie terror coaster
					let goodEra = Technologies.InnoEras[building.eraName]
					for (const resource of production.resources) {
						if (resource.type?.includes("good") && !resource.type?.includes("guild")) {
							goods.hasRandomProduction = true // this is not a perfect solution, because it is general & not per good

							if (resource.type.includes('previous') || resource.subType?.toLowerCase().includes('previous') || resource.id?.toLowerCase().includes('previous'))
								goodEra = Technologies.getPreviousEraIdByCurrentEraName(building.eraName);
							else if (resource.type.includes('next') || resource.subType?.toLowerCase().includes('next') || resource.id?.toLowerCase().includes('next'))
								goodEra = Technologies.getNextEraIdByCurrentEraName(building.eraName);
							else
								goodEra = Technologies.getEraIdByCurrentEraName(building.eraName);

							let boostedExtra = Math.round(resource.amount*goodsBoost/100)

							if (goods.eras[goodEra] === undefined)
								goods.eras[goodEra] = parseFloat((resource.amount + boostedExtra) * resource.dropChance);
							else
								goods.eras[goodEra] += parseFloat((resource.amount + boostedExtra) * resource.dropChance);
						}
					}
				}
				if (production.type === 'genericReward' && /good/.test(production.resources?.icon)) { // e.g. eco hub
					let goodEra = Technologies.InnoEras[building.eraName];
					if (production.resources.id.includes('previous'))
						goodEra = Technologies.getPreviousEraIdByCurrentEraName(building.eraName);
					else if (production.resources.icon === "next_age_goods" || production.resources.id.includes('next'))
						goodEra = Technologies.getNextEraIdByCurrentEraName(building.eraName);
					if (goods.eras[goodEra] === undefined)
						goods.eras[goodEra] = parseInt(production.resources.amount);
					else 
						goods.eras[goodEra] += parseInt(production.resources.amount);
				}
			}
		}
		if (Object.keys(goods).length > 0) {
			return goods;
		}
	},


	getBuildingGuildGoodsByEra(current, building, boosted = false) {	
		let productions = (current ? building.state.production : building.production)
		let goods = {
			eras: {}
		}
		if (productions) {
			let goodsBoost = 0;
			if (boosted)
				goodsBoost = Boosts.Sums.guild_goods_production || 1;
			for (let production of productions) {
				if (production.type !== 'guildResources' || production.resources === undefined) continue;

				for (let resourceName of Object.keys(production?.resources)) {
					let good = FH.Goods.List.find(x => x.id === resourceName) || (FH.Goods.Data?.[resourceName]?.era && Technologies.InnoEras[FH.Goods.Data[resourceName].era] !== undefined ? FH.Goods.Data[resourceName] : undefined);
					let goodEra = Technologies.InnoEras[building.eraName];
					let isGood = false;

					if (good !== undefined) {
						goodEra = Technologies.InnoEras[good.era]
						resourceName = good.id
						isGood = true
					}
					else if (resourceName.includes('random_good_of_') || resourceName.includes('all_goods_of_')) {
						isGood = true
					}

					if (isGood) {
						let boostedExtra = Math.round(production.resources[resourceName]*goodsBoost/100)
						if (resourceName.includes('all_goods_of_')) 
							boostedExtra = Math.round(production.resources[resourceName]/5*goodsBoost/100)*5;
						// dont apply boost to GBs
						if (building.type == "greatbuilding")
							boostedExtra = 0;
						
						if (goods.eras[goodEra] === undefined) 
							goods.eras[goodEra] = parseInt(production.resources[resourceName])+boostedExtra;
						else
							goods.eras[goodEra] += parseInt(production.resources[resourceName])+boostedExtra;
					}
				}
			}
		}
		if (Object.keys(goods.eras).length > 0) {
			return goods;
		}
	},


	setType(metaData) {	
		return metaData.type
	},


	setDecayed(data) {	
		return (data.decayedFromCityEntityId !== undefined)
	},


	async canAscend(buildingEntityId) {	
		return (await CityMap.AscendingBuildings).hasOwnProperty(buildingEntityId);
	},


	updateBuildingState(id, data) {
		let building = FH.Main.CityBuildingsData[id];
		if (!building) return;
		building.state.name = this.setState(data);
		building.state.times = this.setStateTimes(data);
		building.state.isExpired = this.isExpiredBuilding(data);
		building.state.decayTime = this.setDecayTime(data);
		building.state.isDecayed = this.setDecayed(data);
		building.state.level = (data.type === "greatbuilding" ? data.level : null);
		building.state.max_level = (data.type === "greatbuilding" ? data.max_level : null);
		building.state.isPolivated = this.setPolivation(data, building.entityId);
		building.state.connected = this.setConnection(building.entityId, data);
		building.state.production = this.setCurrentProductions(data, building.entityId, building.eraName);
	},


	createBuildings(data=Object.values(FH.Main.CityMapData)) {
		if (FH.ActiveMap === 'OtherPlayer') {
			data = Object.values(CityMap.OtherPlayer.mapData);
		}
		else if (!Productions.BoostableSums)
			Productions.BoostableSums = {}; // rating a building would start this function again
		let newOtherPlayerBuildings = false;

		for (let building of data) {
			if (FH.ActiveMap === 'OtherPlayer' && building.eraName !== undefined) continue
			let metaData = FH.Main.CityEntities[building.cityentity_id];
			let era = Technologies.getEraName(building.cityentity_id, building.level);
			let newCityEntity = CityBuildings.createBuilding(metaData, era, building);

			if (FH.ActiveMap === 'OtherPlayer') {
				CityMap.OtherPlayer.mapData[building.id] = newCityEntity
				newOtherPlayerBuildings = true;
			}
			else
				FH.Main.CityBuildingsData[building.id] = newCityEntity
		}

		// only rate boost multipliers when all boosts of the city are available
		if (newOtherPlayerBuildings) {
			let buildings = Object.values(CityMap.OtherPlayer.mapData);
			let sums = CityMap.OtherPlayer.boostSums = {};
			for (let building of buildings) {
				for (let boost of (building.boosts || [])) {
					if (boost.isMultiplier) continue;
					// to do: set bonuses at some point
					for (let type of boost.type) {
						let key = Boosts.getFeatureType({ type: type, feature: boost.feature });
						sums[key] = (sums[key] || 0) + (boost.value || 0);
					}
				}
			}
		}

		// only rate production boosts when all productions of the city are available
		if (newOtherPlayerBuildings || FH.ActiveMap !== 'OtherPlayer') {
			let buildings = Object.values(FH.ActiveMap === 'OtherPlayer' ? CityMap.OtherPlayer.mapData : FH.Main.CityBuildingsData);
			let boostableSums = {};
			for (let type of Object.values(Productions.CalculatedBoosts).flat())
				boostableSums[type] = Productions.getBoostableSum(type, buildings);

			if (FH.ActiveMap === 'OtherPlayer')
				CityMap.OtherPlayer.boostableSums = boostableSums;
			else
				Productions.BoostableSums = boostableSums;

			// rate again
			for (let building of buildings) {
				if (building.boosts?.some(boost => (boost.isMultiplier && newOtherPlayerBuildings) || boost.type.some(type => Productions.CalculatedBoosts[type])))
					building.rating = Productions.rateBuilding(building);
			}
		}

		return (FH.ActiveMap === 'OtherPlayer' ? CityMap.OtherPlayer.mapData : FH.Main.CityBuildingsData) 
	},


	createBuilding(metaData, era=FH.CurrentEra, data={}) {
		if (typeof(metaData)=="string") {
			metaData=FH.Main.CityEntities[metaData];
		}
		let entity = {
			player_id: data.player_id||0,
			id: data.id||0,

			entityId: data.cityentity_id||metaData.id,
			allyRoom: metaData.components?.AllAge?.ally?.rooms[0]?.allyType || null,
			name: metaData.name,
			type: this.setType(metaData),
			eraName: ((data.cityentity_id||metaData.id).includes("CastleSystem") ? (this.isOtherPlayerEntity(data) ? (CityMap.OtherPlayer.eraName || era) : FH.CurrentEra) : era),
			isSpecial: this.isSpecialBuilding(metaData),
			isLimited: this.isLimitedBuilding(metaData),
			isInInventory: false,
			isBoostable: this.isBoostableBuilding(metaData),
			isInstantFinishDisabled: (((metaData.components?.AllAge?.flags?.flags | 0) & 32) !== 0),
			autoUpgrade: (((metaData.components?.AllAge?.flags?.flags | 0) & 4) !== 0),
			chainBuilding: this.setChainBuilding(metaData),
			setBuilding: this.setSetBuilding(metaData),
			size: this.setSize(metaData),

			population: this.setPopulation(metaData, data, era), 
			happiness: this.setHappiness(metaData, data, era),
			needsStreet: this.needsStreet(metaData),
			
			boosts: this.setBuildingBoosts(metaData, data, era),
			production: this.setAllProductions(metaData, data, era),
			rating: null,

			coords: { x: data.x || 0, y: data.y || 0 },
			
			state: {
				name: this.setState(data),
				times: this.setStateTimes(data),
				isPolivated: this.setPolivation(data, metaData),
				connected: this.setConnection(metaData, data), // fyi: decorations are always connected
				production: this.setCurrentProductions(data, metaData, era),
				isExpired: this.isExpiredBuilding(data),
				decayTime: this.setDecayTime(data),
				level: (data.type === "greatbuilding" ? data.level : null), // level also includes eraId in raw data, we do not like that
				max_level: (data.type === "greatbuilding" ? data.max_level : null),
				isDecayed: this.setDecayed(data)
			}
		}

		entity.rating = Productions.rateBuilding(entity);
		
		//if (entity.type !== "street")
		//	console.log(entity.name, entity, data, metaData);
		return entity;
	},
};