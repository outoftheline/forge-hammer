/*
 * Copyright (C) 2026 FoE-Helper team - All Rights Reserved
 * Copyright (C) 2026 Forge Hammer
 * Licensed under AGPL - see LICENSE.md for details.
 */

FH.proxy.addHandler('CityReconstructionService', 'getDraft', (data, postData) => {
    FH.Main.UpdateActiveMap('reconstruction');
    reconstruction.addToHammerBar();
    if (data?.responseData?.length==0) {
        data.responseData = Object.values(FH.Main.CityMapData).map(x=>({
            "entityId": x.id,
            "position": {
                "x": x.x,
                "y": x.y,
                "__class__": "Position"
            },
            "__class__": "ReconstructionDraftEntity"
        }))
    }
    reconstruction.draft = Object.assign({},...data.responseData.map(b=>({[b.entityId]:b})))
    reconstruction.count = {}
    reconstruction.pages = {
                            prod: [],
                            happ: [],
                            street: [],
                            greatbuilding: [],
                        }
    for (let b of data.responseData) {
        let id = FH.Main.CityMapData[b.entityId].cityentity_id + "#" + (FH.Main.CityMapData[b.entityId].level||0)
        if (!reconstruction.count[id]) reconstruction.count[id] = {placed:0,stored:0}
        if (b.position) 
            reconstruction.count[id].placed++
        else {
            reconstruction.count[id].stored++   
            if (reconstruction.count[id].stored == 1) reconstruction.pageUpdate(id)   
        }
    }
    if(!Settings.GetSetting('ShowReconstructionList')) return;
    reconstruction.showTable();
});

FH.proxy.addHandler('AutoAidService', 'getStates', (data, postData) => {
    if (FH.ActiveMap !== 'reconstruction') return;
    console.log(data);
    
    FH.Main.UpdateActiveMap('main');
    $('#ReconstructionList').remove();
    $('#ReconstructionMap').remove();
    reconstruction.draft = {};
});


FH.proxy.addHandler('InventoryService', 'getGreatBuildings', (data, postData) => {
    if (FH.ActiveMap !== 'reconstruction') return;

    FH.Main.UpdateActiveMap('main');
    $('#ReconstructionList').remove();
    $('#ReconstructionMap').remove();
});

FH.proxy.addRequestHandler('CityReconstructionService', 'saveDraft', (data) => {
    FH.Main.UpdateActiveMap('reconstruction');
    reconstruction.addToHammerBar();
    for (let x of data.requestData[0]) {
        let id = FH.Main.CityMapData[x.entityId].cityentity_id + "#" + (FH.Main.CityMapData[x.entityId].level||0);
        let pagesUpdated=false;
        if (x.position && !reconstruction.draft[x.entityId].position) {
            reconstruction.count[id].placed++;
            reconstruction.count[id].stored--;
            if (reconstruction.count[id].stored==0) {
                reconstruction.pageUpdate(id);
                pagesUpdated=true;
            }
            FH.proxy.triggerCustomHandler('ReconstructionBuildingPlaced',{id:x.entityId,last:(reconstruction.count[id].stored==0)})

            $('#ReconstructionMapGrid .map-grid').append(reconstruction.placeBuildingOnMap(x));
        } else if (!x.position) {
            reconstruction.count[id].placed--;
            reconstruction.count[id].stored++;
            if (reconstruction.count[id].stored==1) {
                reconstruction.pageUpdate(id);
                pagesUpdated=true;
            }
            $(`#ReconstructionMapGrid [data-id=${x.entityId}]`).remove();
        } else if (x.position && reconstruction.draft[x.entityId].position) {
            $(`#ReconstructionMapGrid [data-id=${x.entityId}]`).remove();
            $('#ReconstructionMapGrid .map-grid').append(reconstruction.placeBuildingOnMap(x));
        }

        reconstruction.draft[x.entityId] = x
        $('.reconstructionLine[data-page_id="'+id+'"] td:nth-child(2)').html("x"+reconstruction.count[id].stored)
        if (reconstruction.count[id].stored > 0) 
            $('.reconstructionLine[data-page_id="'+id+'"]').show();
        else 
            $('.reconstructionLine[data-page_id="'+id+'"]').hide();
        if (pagesUpdated) reconstruction.updateTable();
    }
    reconstruction.filterBuildings();
});

let reconstruction = {
    draft:null,
    count:null,
    pageMapper:{
        "culture":"happ",
        "cultural_goods_production":"prod",
        "decoration":"happ",
        "diplomacy":"happ",
        "static_provider":"happ",
        "random_production":"prod",
        "military":"prod",
        "goods":"prod",
        "production":"prod",
        "residential":"prod",
        "tower":"prod",
        "clan_power_production":"prod"
    },
    pages: null,
    rcIcons:null,
    roadIcons:null,
    planBuildings:null,
    selectedPlanId:null,
    mapScale: 20,
    followFrame: null,
    followFailed: false,
    followEnabled: FH.Storage.getItem('ReconstructionMapFollow') !== 'false',
    overlayHidden: false,
    mapButtonState: null,
    filterValue: '',
    sizeTermRegEx: /^\d+x\d*$/,

    parseFilter:(raw)=>{
        return (raw||'').toLowerCase().split('|').map(t => t.trim()).filter(t => t !== '');
    },

    buildingFilterMatch:(el,terms)=>{
        if (terms.length === 0) return false;
        let size = (el.dataset.size || '').toLowerCase();
        let entityId = (el.dataset.meta_id || '').toLowerCase();
        let text = (el.dataset.text || $(el).find('[data-text]').attr('data-text') || '').toLowerCase();

        return terms.some(term => {
            if (term.startsWith('_')) return entityId.includes(term.slice(1));
            if (reconstruction.sizeTermRegEx.test(term)) return size.startsWith(term);
            return new RegExp(term,"i").test(text);
        });
    },

    filterBuildings:()=>{
        let input = $('#reconstructionFilter');
        if (input.length) reconstruction.filterValue = input.val();
        let search = reconstruction.parseFilter(reconstruction.filterValue);

        $('#ReconstructionListBody tbody').toggleClass('filtering', search.length > 0);

        $('.reconstructionLine').each((x,y) => {
            y.classList.toggle('matched', reconstruction.buildingFilterMatch(y, search));
        });

        $('.map-building').each((x,y) => {
            y.classList.toggle('highlight', reconstruction.buildingFilterMatch(y, search));
        });
    },

    pageUpdate:(id)=>{
        let meta = FH.Main.CityEntities[id.split("#")[0]]
        if (["friends_tavern",
            "main_building",
            "impediment",
            "hub_part",
            "off_grid",
            "outpost_ship",
            "hub_main"].includes(meta.type)) return
        let page = id[0]=="W"? "prod" : reconstruction.pageMapper[meta.type]||meta.type
        if (reconstruction.count[id].stored==0) { //remove from pages
            reconstruction.pages[page].splice(reconstruction.pages[page].indexOf(id),1)
        } else { //add to pages
            reconstruction.pages[page].unshift(id)
        }
    },
    updateTable:()=>{
        if (!reconstruction.rcIcons) return; // the list was never opened
        for (let [page,list] of Object.entries(reconstruction.pages)) {
            for (let i = 0;i<list.length;i++) {
                $('.reconstructionLine[data-page_id="'+list[i]+'"] td:nth-child(3)').html(`<img src="${reconstruction.rcIcons[page]}">`+(Math.floor(i/4)+1))
            }
        }
    },
    showTable:()=>{
        if (!reconstruction.rcIcons) {
            reconstruction.rcIcons = {
                happ:srcLinks.get("/shared/gui/reconstructionmenu/rc_icon_happynessbuildings.png",true),
                prod:srcLinks.get("/shared/gui/reconstructionmenu/rc_icon_productionbuildings.png",true),
                greatbuilding:srcLinks.get("/shared/gui/constructionmenu/icon_greatbuilding.png",true),
                street:srcLinks.get("/shared/gui/constructionmenu/icon_street.png",true),
            }
            reconstruction.roadIcons = {
                0:"",
                1:srcLinks.icons("road_required"),
                2:srcLinks.icons("street_required")
            }
        }             
        
        if ( $('#ReconstructionList').length === 0 ) {
			FH.HTML.Box({
				id: 'ReconstructionList',
				title: FH.t('Boxes.ReconstructionList.Title'),
				auto_close: true,
				dragdrop: true,
				minimize: true,
				resize: true,
			    active_maps: "reconstruction",
				popout: {w: 500, h: 600},
				settings: () => {
					$('#ReconstructionListSettingsBox').html(`<label><input type="checkbox" class="auto-open" ${Settings.GetSetting('ShowReconstructionList') ? 'checked' : ''} /> ${FH.t('Boxes.Settings.Autostart')}</label>`);
					$('#ReconstructionListSettingsBox .auto-open').on('change', function(){
						Settings.SetSetting('ShowReconstructionList', this.checked);
					});
				}
			});
        } else {
            FH.HTML.CloseOpenBox('ReconstructionList');
            return;
        }
        
        h =`<table class="sortable-table foe-table">
                <thead class="sticky">
                    <tr><th colspan="6"><input name="reconstructionFilter" id="reconstructionFilter" placeholder="${FH.t('Boxes.ProductionsRating.Filter')}: neo|_gbg|4x4" value="" /></th></tr>
                    <tr class="sorter-header">
                        <th data-type="reconstructionSizes">${FH.t('Boxes.CityMap.Building')}</th>
                        <th class="no-sort">#</th>
                        <th class="no-sort text-center">${srcLinks.icons("icon_copy")}</th>
                        <th class="is-number" data-type="reconstructionSizes">${srcLinks.icons("road_required")}</th>
                        <th class="is-number" data-type="reconstructionSizes"></th>
                        <th class="is-number" data-type="reconstructionSizes"></th>
                    </tr>
                </thead><tbody class="reconstructionSizes">`
        for (let [id,b] of Object.entries(reconstruction.count)) {
            let meta=FH.Main.CityEntities[id.split("#")[0]]
            let width = meta.width||meta.components.AllAge.placement.size.x
            let length = meta.length||meta.components.AllAge.placement.size.y
            let road = meta?.components?.AllAge.streetConnectionRequirement?.requiredLevel || meta?.requirements?.street_connection_level || 0
            h+=`<tr class="reconstructionLine helperTT" data-callback_tt="building" data-page_id="${id}" data-meta_id="${id.split("#")[0]}" ${b.stored==0 ? ' style="display:none"' : ""} data-size="${length}x${width}">
                    <td data-text="${FH.helper.str.cleanup(meta.name)}">${meta.name}</td>
                    <td>x${b.stored}</td>
                    <td></td>
                    <td data-number="${road}">${reconstruction.roadIcons[road]}</td>
                    <td data-number="${length*100+width}">${length} x</td>
                    <td data-number="${width*100+length}">${width}</td>
                </tr>`
        }
        h +=`</tbody></table>`


        $('#ReconstructionListBody').html(h);
        $('#reconstructionFilter').val(reconstruction.filterValue).on('input', reconstruction.filterBuildings);
        reconstruction.filterBuildings();
        $('#ReconstructionListBody .sortable-table').tableSorter();
        setTimeout(reconstruction.updateTable,200);

    },
    
    addToHammerBar:()=>{
        FH.HTML.AddCssFile('reconstruction');
        FH.HammerBar.setItem({
            id: 'ReconstructionListButton',
            maps: ['reconstruction'],
            content: FH.t('Boxes.ReconstructionList.Button'),
            class: 'clickable',
            onClick: () => reconstruction.showTable()
        });
        FH.HammerBar.setItem({
            id: 'ReconstructionMapButton',
            maps: ['reconstruction'],
            content: FH.t('Boxes.ReconstructionMap.Title'),
            class: $('#ReconstructionMap').length ? 'clickable active' : 'clickable',
            onClick: () => $('#ReconstructionMap').length ? FH.HTML.CloseOpenBox('ReconstructionMap') : reconstruction.showMap()
        });
    },

    // While the map follows the camera its window is hidden: the Map button turns it on and off, an eye next to it hides and shows the overlay, and a gear opens the settings.
    updateMapButtons:(open, following)=>{
        FH.HammerBar.setItem({ id: 'ReconstructionMapButton', class: open ? 'clickable active' : 'clickable' });
        if (following) {
            FH.HammerBar.setItem({
                id: 'ReconstructionMapVisibilityButton',
                maps: ['reconstruction'],
                content: `<img src="${FH.extUrl}images/hud/${reconstruction.overlayHidden ? 'open-eye-hidden' : 'open-eye'}.png" alt="">`,
                class: 'clickable',
                onClick: () => {
                    reconstruction.overlayHidden = !reconstruction.overlayHidden;
                    reconstruction.updateMapButtons(true, true);
                }
            });
            FH.HammerBar.setItem({
                id: 'ReconstructionMapSettingsButton',
                maps: ['reconstruction'],
                content: '<span class="fh-icon-settings"></span>',
                class: 'clickable',
                onClick: () => reconstruction.toggleMapSettings()
            });
        } else {
            FH.HammerBar.removeItem('ReconstructionMapVisibilityButton');
            FH.HammerBar.removeItem('ReconstructionMapSettingsButton');
            $('.map-settings-panel').remove();
        }
    },

    toggleMapSettings:()=>{
        if ($('#ReconstructionMapSettingsBox').length) {
            $('#ReconstructionMapSettingsBox').remove();
            return;
        }
        let gear = document.getElementById('ReconstructionMapSettingsButton').getBoundingClientRect();
        $('<div id="ReconstructionMapSettingsBox" class="settingsbox-wrapper map-settings-panel"></div>')
            .css({ left: `${gear.left}px`, top: `${gear.bottom + 12}px` })
            .appendTo('#game_body');
        reconstruction.mapSettings();
    },

    showMap:(stayOpen = false)=>{
        if ( $('#ReconstructionMap').length === 0 ) {
            reconstruction.followFailed = false;
            reconstruction.overlayHidden = false;
            FH.HTML.Box({
                id: 'ReconstructionMap',
                title: FH.t('Boxes.ReconstructionMap.Title'),
                auto_close: true,
                dragdrop: true,
                minimize: true,
                resize: true,
			    active_maps: "reconstruction",
                settings: reconstruction.mapSettings
            });
        } else if (stayOpen) {
            FH.HTML.CloseOpenBox('ReconstructionMap');
            return;
        }

        let storedUnit = parseInt(FH.Storage.getItem('ReconstructionMapScale') || 80);
        let storedOpacity = parseFloat(FH.Storage.getItem('ReconstructionMapOpacity') || 0.9);

        let c = `<div id="ReconstructionMapGrid" class="map-grid-wrapper" style="--scale:${storedUnit};opacity:${storedOpacity}">
                <div class="map-grid">`;

        for(let area of CityMap.Main.unlockedAreas) {
            let startArea = area.width === 16 ? ' startarea' : '';
            c += `<span class="map-bg${startArea}" style="left:${area.x*reconstruction.mapScale||0}px;top:${area.y*reconstruction.mapScale||0}px;"></span>`
		}

        if (reconstruction.planBuildings) {
            for (let b of reconstruction.planBuildings) {
                c += reconstruction.placePlanBuildingOnMap(b);
            }
        }

        for (let item of Object.values(reconstruction.draft)) {
            c += reconstruction.placeBuildingOnMap(item);
        }

        c += `</div>
        </div>`;
        $('#ReconstructionMapGrid').remove();
        $('#ReconstructionMapBody').html(c);
        reconstruction.filterBuildings();
        reconstruction.followCamera();
    },

    /* While the game's city view is known, the grid lives in its own layer right above the game canvas, so the extension's windows stay on top.
     * Without a city view (the hook found nothing, e.g. after a game update) it stays in the window body with its fixed CSS position. The same
     *   happens when following is turned off in the settings, or after an error until the map is opened again.
     */
    followCamera:()=>{
        if (reconstruction.followFrame) return;
        let setStyle = (el, prop, value) => {
            if (el.dataset[prop] === value) return;
            el.dataset[prop] = value;
            el.style[prop] = value;
        };
        let step = () => {
            let box = document.getElementById('ReconstructionMap');
            let grid = document.getElementById('ReconstructionMapGrid');
            let setButtons = (open, following) => {
                let state = `${open}|${following}`;
                if (reconstruction.mapButtonState === state) return;
                reconstruction.mapButtonState = state;
                reconstruction.updateMapButtons(open, following);
            };
            if (!box || !grid) {
                $('#ReconstructionMapLayer').remove();
                setButtons(false, false);
                reconstruction.followFrame = null;
                return;
            }
            let canvas = document.querySelector('#openfl-content canvas');
            let rect = canvas?.getBoundingClientRect();
            let canFollow = reconstruction.followEnabled && !reconstruction.followFailed;
            let scene = canFollow ? reconstruction.activeIsoScene() : null;
            let ratio = rect && scene ? rect.width / (scene._viewPort?.width || rect.width) : 0;
            let transform = ratio ? reconstruction.cameraTransform(scene, ratio) : null;
            let layer = document.getElementById('ReconstructionMapLayer');

            if (transform === null) {
                if (layer) {
                    $('#ReconstructionMapBody').append(grid);
                    grid.style.transform = grid.dataset.transform = '';
                    grid.dataset.moving = '';
                    $('#ReconstructionMapMoving').remove();
                    $(grid).find('.moving-origin').removeClass('moving-origin');
                    box.classList.remove('following');
                    layer.remove();
                }
                setButtons(true, false);
            } else {
                if (!layer) {
                    layer = $('<div id="ReconstructionMapLayer"></div>').insertAfter('#container')[0];
                }
                if (grid.parentElement !== layer) {
                    layer.append(grid);
                    box.classList.add('following');
                }
                setButtons(true, true);
                reconstruction.drawMovingBuilding(grid);
                setStyle(layer, 'display', reconstruction.overlayHidden || reconstruction.gameWindowOpen() ? 'none' : '');
                setStyle(layer, 'left', `${rect.left}px`);
                setStyle(layer, 'top', `${rect.top}px`);
                setStyle(layer, 'width', `${rect.width}px`);
                setStyle(layer, 'height', `${rect.height}px`);
                setStyle(layer, 'clipPath', reconstruction.hudClipPath(rect.width, rect.height));
                setStyle(grid, 'transform', transform);
            }
            reconstruction.followFrame = requestAnimationFrame(safeStep);
        };
        let safeStep = () => {
            try {
                step();
            } catch (error) {
                console.error('Reconstruction map: could not follow the camera', error);
                // A second error comes from the fallback itself, so trying again would only repeat it on every frame.
                reconstruction.followFrame = reconstruction.followFailed ? null : requestAnimationFrame(safeStep);
                reconstruction.followFailed = true;
            }
        };
        reconstruction.followFrame = requestAnimationFrame(safeStep);
    },

    // The game draws its menus into the city's canvas, so the map leaves holes for them.
    hudClipPath:(width, height)=>{
        let menu = (FH.game?.constructionMenus || []).findLast(m => m.__class__?.__name__?.endsWith('.ReconstructionMenu') && m.stage);
        let holes = [];
        try {
            let ratio = width / menu.stage.stageWidth;
            let bounds = menu.getBounds(menu.stage);
            holes.push([bounds.x * ratio, bounds.y * ratio, bounds.width * ratio, bounds.height * ratio]);
        } catch (e) {
            holes.push([0, height - 535, 225, 535]);
        }
        holes.push([width - 40, 0, 40, height]);
        holes.push([width / 2 - 85, 0, 190, 70]);

        let path = `M0 0H${width}V${height}H0Z`;
        for (let [x, y, w, h] of holes) {
            path += ` M${x} ${y}h${w}v${h}h${-w}Z`;
        }
        return `path(evenodd, "${path}")`;
    },

    /* The game draws the building being dragged (from storage or from its old place) only under the map, so the map draws it too and dims its
     *   old place until the game reports the new one.
     */
    drawMovingBuilding:(grid)=>{
        let moving = null;
        for (let mode of (FH.game?.dragModes || [])) {
            try {
                let entity = mode._selectedEntity;
                if (!entity) continue;
                let position = entity.get_tilePosition();
                moving = { id: entity.get_id(), x: position.x, y: position.y };
                break;
            } catch (e) {}
        }
        let key = moving ? `${moving.id}|${moving.x}|${moving.y}` : '';
        if (grid.dataset.moving === key) return;
        grid.dataset.moving = key;

        $('#ReconstructionMapMoving').remove();
        $(grid).find('.moving-origin').removeClass('moving-origin');
        if (!moving || !FH.Main.CityMapData[moving.id]) return;
        $(grid).find(`[data-id=${moving.id}]`).addClass('moving-origin');
        $(reconstruction.placeBuildingOnMap({ entityId: moving.id, position: { x: moving.x, y: moving.y } }))
            .attr({ id: 'ReconstructionMapMoving', 'data-id': null })
            .addClass('moving')
            .appendTo($(grid).find('.map-grid'));
    },

    // Any game window (a confirmation like "Revert Changes" included) hides the map, since the game draws it into the canvas below the map.
    gameWindowOpen:()=>{
        return (FH.game?.windowViews || []).some(view => {
            try {
                return view.stage && view.hasOpenWindow();
            } catch (e) {
                return false;
            }
        });
    },

    // The newest caught city view that is on stage now. Its container is a Starling object, unlike the game's menus and windows.
    activeIsoScene:()=>{
        return (FH.game?.isoScenes || []).findLast(scene => {
            try {
                return scene._camera && scene._parentContainer.get_stage();
            } catch (e) {
                return false;
            }
        }) || null;
    },

    // Maps the flat grid (mapScale px per tile) onto the canvas from where the game puts three tile corners right now.
    cameraTransform:(scene, ratio)=>{
        try {
            let origin = scene.isoToScreen(0, 0);
            let right = scene.isoToScreen(1, 0);
            let down = scene.isoToScreen(0, 1);
            let unit = reconstruction.mapScale;
            let matrix = [
                (right.x - origin.x) * ratio / unit,
                (right.y - origin.y) * ratio / unit,
                (down.x - origin.x) * ratio / unit,
                (down.y - origin.y) * ratio / unit,
                origin.x * ratio,
                origin.y * ratio
            ];
            if (matrix.some(v => !isFinite(v))) return null;
            return `matrix(${matrix.join(', ')})`;
        } catch (e) {
            return null;
        }
    },
    placeBuildingOnMap:(data)=>{
        let meta = FH.Main.CityEntities[FH.Main.CityMapData[data.entityId].cityentity_id];
        if (meta.type.includes("hub") || meta.type === "off_grid" || meta.type === "outpost_ship" || meta.type === "friends_tavern") return '';

        let width = meta.width||meta.components.AllAge.placement.size.x;
        let height = meta.length||meta.components.AllAge.placement.size.y;
        let needsStreet = meta?.components?.AllAge.streetConnectionRequirement?.requiredLevel || meta?.requirements?.street_connection_level || 0;
        let street = needsStreet === 0 ? ' roadless' : '';
        let type = needsStreet === 0 ? 'roadless' : meta.type;
        let matched = reconstruction.isPlanMatch(data.position?.x||0, data.position?.y||0, width, height, type) ? ' matched' : '';
        let c = '';
        if (data.position !== undefined) {
            c += `<span data-id="${data.entityId}" data-text="${meta.name}" data-size="${height + 'x' + width}" data-meta_id="${meta.id}" class="map-building ${meta.type}${street}${matched}" 
                    style="left:${data.position?.x*reconstruction.mapScale||0}px;top:${data.position?.y*reconstruction.mapScale||0}px;
                        width:${width*reconstruction.mapScale}px;height:${height*reconstruction.mapScale}px;">
                </span>`;
        }
        return c;
    },

    placePlanBuildingOnMap:(b)=>{
        return `<span class="map-building-ghost ${b.type}" 
                style="left:${b.x*reconstruction.mapScale}px;top:${b.y*reconstruction.mapScale}px;
                    width:${b.width*reconstruction.mapScale}px;height:${b.height*reconstruction.mapScale}px;">
            </span>`;
    },

    isPlanMatch:(x,y,width,height,type)=>{
        if (!reconstruction.planBuildings) return false;
        return reconstruction.planBuildings.some(b => (b.x === x||0) && (b.y === y||0) && b.width === width && b.height === height && b.type === type);
    },

    loadPlanOverlay: async (planId) => {
        if (!planId) {
            reconstruction.planBuildings = null;
            reconstruction.showMap(true);
            return;
        }
        try {
            let rows = await FH.Main.sendExtMessage({ type: 'Planner.getBuildingList', planId });
            reconstruction.planBuildings = (rows||[])
                .map(row => {
                    let parsed = {};
                    try { parsed = row.JSON ? JSON.parse(row.JSON) : {}; } 
                    catch(e) { parsed = {}; }
                    if (parsed.stored) return null;

                    let meta = FH.Main.CityEntities[parsed.cityentity_id];
                    if (!meta) return null;

                    if (["friends_tavern","impediment","hub_part","off_grid","outpost_ship","hub_main"].includes(meta.type)) return null;

                    let width = meta.width||meta.components.AllAge.placement.size.x;
                    let height = meta.length||meta.components.AllAge.placement.size.y;
                    let type = CityBuildings.needsStreet(meta) === 0 ? 'roadless' : meta.type;

                    return { x: row.x, y: row.y, width, height, type };
                })
                .filter(Boolean);
        } catch (e) {
            console.error('Reconstruction: failed to load plan overlay', e);
            reconstruction.planBuildings = null;
        }
        reconstruction.showMap();
    },
    mapSettings:()=>{
        let storedUnit = parseFloat(FH.Storage.getItem('ReconstructionMapScale') || 80);
        let storedOpacity = parseFloat(FH.Storage.getItem('ReconstructionMapOpacity') || 0.9);
        let c = `<label><input type="checkbox" class="follow-camera" ${reconstruction.followEnabled ? 'checked' : ''} /> ${FH.t('Boxes.ReconstructionMap.FollowCamera')}</label>
            <br><select class="scale-view" name="reconstructionscale">
			<option data-scale="50" ${storedUnit === 50 ? 'selected' : ''}>S</option>
			<option data-scale="80" ${storedUnit === 80 ? 'selected' : ''}>M</option>
			<option data-scale="100" ${storedUnit === 100 ? 'selected' : ''}>L</option>
			<option data-scale="156.1" ${storedUnit === 156.1 ? 'selected' : ''}>XL</option>
            </select>
            <br><label>${FH.t('Boxes.CityBuilder.Opacity')} <input type="range" class="opacity" name="opacity" min="0.01" max="1" step="0.01" value="${storedOpacity}" /></label>
            <br><select class="plan-overlay" name="planoverlay"><option value="">- ${FH.t('Boxes.ReconstructionMap.LoadPlan')} -</option></select>`;

		$('#ReconstructionMapSettingsBox').html(c).promise().done(function() {

            // The window and the gear use the same settings box id, so the box must not stay behind in the window when that gets hidden.
            $('#ReconstructionMapSettingsBox .follow-camera').on('change', function(){
                reconstruction.followEnabled = this.checked;
                reconstruction.followFailed = false;
                FH.Storage.setItem('ReconstructionMapFollow', this.checked);
                $('#ReconstructionMapSettingsBox').remove();
            });

            $('#ReconstructionMapSettingsBox .scale-view').on('change', function(){
                let unit = parseFloat($('.scale-view option:selected').data('scale'));
                FH.Storage.setItem('ReconstructionMapScale', unit);
                $('#ReconstructionMapGrid').css('--scale', unit);
            });

            $('#ReconstructionMapSettingsBox .opacity').on('change', function(){
                let val = parseFloat($('#ReconstructionMapSettingsBox .opacity').val());
                FH.Storage.setItem('ReconstructionMapOpacity', val);
                $('#ReconstructionMapGrid').css('opacity', val);
            });

            FH.Main.sendExtMessage({ type: 'Planner.getPlanList' }).then(plans => {
                let options = (plans||[]).map(p => `<option value="${p.id}">${FH.helper.str.cleanup(p.name)}</option>`).join('');
                $('#ReconstructionMapSettingsBox .plan-overlay').append(options);
                if (reconstruction.planBuildings && reconstruction.selectedPlanId) {
                    $('#ReconstructionMapSettingsBox .plan-overlay').val(reconstruction.selectedPlanId);
                }
            }).catch(e => console.error('Reconstruction: failed to load plan list', e));

            $('#ReconstructionMapSettingsBox .plan-overlay').on('change', function(){
                let planId = $(this).val();
                reconstruction.selectedPlanId = planId || null;
                reconstruction.loadPlanOverlay(planId ? parseInt(planId) : null);
            });

        });
    }
}