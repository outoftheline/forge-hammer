/*
 * Copyright (C) 2026 FoE-Helper team - All Rights Reserved
 * Licensed under AGPL - see LICENSE.md for details.
 */


/*
How-to set tooltip for Element x:
- give Element x class "helperTT"
- set data-attribute "data-callback_tt" to set the tooltip content
    - if the data-attribute evaluates to be a function, the event paramenter of the triggering "pointerenter" event will be passed through

e.g.:
 `<td class="helperTT" data-callback_tt="Tooltips.buildingTT">Ipsum Lorem</td>`;
*/
{
let Tooltips = {

    /** @type {Map<Document, HTMLElement>} one tooltip container per document (game window + pop-outs) */
    hosts: new Map(),
    activeDoc: null,
    containerActive:false,
    targetElement:null,
    callbacks:{},
    mousePosition:{},

    /** container of the game window - kept for backwards compatibility */
    get Container() {
        return Tooltips.hosts.get(document) || null;
    },
    
    init: async () => {
        await FH.StartUpDone

		FH.HTML.AddCssFile('customTooltip');

        Tooltips.attach(document);

        $(`<div id="QIActions" class="helperTT" data-callback_tt="QIActions">${srcLinks.icons("time")}</div>`).appendTo('body').hide();    
        $(`<div id="RewardsList"></div>`).appendTo('body');    
    },

    /**
     * Creates a tooltip container in the given document and binds the .helperTT handlers to it.
     * Called for the game document on startup and for every pop-out window that is opened.
     *
     * @param {Document} doc
     */
    attach: (doc) => {
        if (!doc || Tooltips.hosts.has(doc)) return Tooltips.hosts.get(doc);

        let container = doc.createElement("div");
        container.id = "TooltipContainer"
        container.className = "window-box"
        container.setAttribute('style', 'z-index:1000; position: absolute; display: none; pointer-events: none;');
        (doc.getElementById('game_body') || doc.body).appendChild(container);

        Tooltips.hosts.set(doc, container);

        doc.defaultView.addEventListener("pointermove", Tooltips.followMouse);

        $(doc.body).on("pointerenter", ".helperTT", Tooltips.onEnter);
        $(doc.body).on("pointerleave", ".helperTT", Tooltips.onLeave);

        return container;
    },

    /**
     * @param {Document} doc
     */
    detach: (doc) => {
        if (!doc || !Tooltips.hosts.has(doc)) return;

        if (Tooltips.activeDoc === doc) Tooltips.deactivate();

        try {
            doc.defaultView?.removeEventListener("pointermove", Tooltips.followMouse);
            $(doc.body).off("pointerenter", ".helperTT", Tooltips.onEnter);
            $(doc.body).off("pointerleave", ".helperTT", Tooltips.onLeave);
            Tooltips.hosts.get(doc)?.remove();
        } catch (e) {}

        Tooltips.hosts.delete(doc);
    },

    /**
     * Tooltip container belonging to an element / event target
     *
     * @param target DOM element, event or nothing
     */
    containerFor: (target) => {
        let node = target?.currentTarget || target?.target || target,
            doc = node?.ownerDocument || document;

        return Tooltips.hosts.get(doc) || Tooltips.hosts.get(document) || null;
    },

    /** container of the tooltip that is currently shown */
    activeContainer: () => {
        return Tooltips.hosts.get(Tooltips.activeDoc || document) || null;
    },

    onEnter: async (e) => {
        if (!e.currentTarget.dataset.callback_tt) return;

        Tooltips.activate(e.currentTarget)
        Tooltips.position(e)

        let f = e.currentTarget.dataset.callback_tt;
        if (Tooltips.callbacks[f]) f = Tooltips.callbacks[f];
        if (typeof(f) == "function") {
            let content = await(f(e));
            if (content) {
                Tooltips.set(content, e.currentTarget)
            } else {
                Tooltips.deactivate()
            }
        } else
            Tooltips.set(f, e.currentTarget);
    },

    onLeave: () => {
        Tooltips.deactivate()
    },

    set: (content, target = null) => {
        if (!content) return
        let container = target ? Tooltips.containerFor(target) : Tooltips.activeContainer();
        if (!container) return
        container.innerHTML = content;
        Tooltips.checkposition()
    },
    addCallback: (id,callback) => {
        Tooltips.callbacks[id] = callback;
    },
    position: (event) => {
        let container = Tooltips.activeContainer();
        if (!container) return

        let win = container.ownerDocument.defaultView;

        container.style.left = (event.x + win.scrollX + 10) + "px";
        container.style.top = (event.y + win.scrollY + 10) + "px";
        Tooltips.checkposition()
    },
    checkposition: () => {
        try {
            let container = Tooltips.activeContainer();

            if(Tooltips.containerActive && container) {
                const win = container.ownerDocument.defaultView;
                let ch = container.firstChild.clientHeight || container.clientHeight;
                let cw = container.firstChild.clientWidth || container.clientWidth;
                if (ch + 7+Number(container.style.top.replace("px","")) > container.parentElement.clientHeight + win.scrollY) {
                    let newTop = container.parentElement.clientHeight + win.scrollY - ch-7
                    if (newTop<0) newTop=0
                    container.style.top=newTop+"px"
                }
                if (cw+7+Number(container.style.left.replace("px","")) > container.parentElement.clientWidth + win.scrollX) {
                    let newLeft = container.parentElement.clientWidth + win.scrollX - cw-7
                    if (newLeft<0) newLeft=0
                    container.style.left=newLeft+"px"
                }
            }
        } catch (e) {

        }
    },
    activate:(target = null) => {
        let container = target ? Tooltips.containerFor(target) : Tooltips.activeContainer();
        if (!container) return

        // a tooltip in another window may still be visible
        if (Tooltips.activeDoc && Tooltips.activeDoc !== container.ownerDocument) Tooltips.deactivate();

        Tooltips.activeDoc = container.ownerDocument;
        Tooltips.containerActive = true;
        container.style.display = "block";
    },
                
    deactivate:() => {
        let container = Tooltips.activeContainer();

        Tooltips.containerActive = false;
        if (container) container.style.display = "none";
    },
    followMouse:(event)=>{
        Tooltips.mousePosition={x:event.x,y:event.y};
        if (!Tooltips.containerActive) return;

        // only the window the tooltip is shown in moves it
        let container = Tooltips.activeContainer();
        if (!container || container.ownerDocument !== (event.target?.ownerDocument || event.view?.document || document)) return;

        Tooltips.position(event)
    },
    buildingTT: async (e)=>{
        let buildingId=e?.currentTarget?.dataset?.id
        let id = e?.currentTarget?.dataset?.meta_id||FH.Main?.CityMapData[buildingId]?.cityentity_id
        if (!id) return

        let era =  e?.currentTarget?.dataset?.era||Technologies.InnoEraNames[FH.Main?.CityMapData[e?.currentTarget?.dataset?.id]?.level]
        let meta = FH.Main.CityEntities[id]
        let allies =  JSON.parse(e?.currentTarget?.dataset?.allies||"null")
        let eff =  Math.round(JSON.parse(e?.currentTarget?.dataset?.eff||"null"))
        //let eff = Math.round(e?.currentTarget?.previousElementSibling?.dataset?.number)
        if  (!eff) eff=Math.round(100 * Productions.rateBuildings([id],true,era||FH.CurrentEra)?.[0]?.rating.totalScore||0)

        let upgrades = Kits.UpgradeSpan(id);
        
        let h = `
            <div class="buildingTT">
                <h2>
                    <span>
                        ${meta.name}  ${eff ? `(${FH.t("Boxes.Kits.Efficiency")}: ${eff})`:''}
                    </span>
                    ${upgrades}
                </h2>
                <table class="foe-table">
                    <tr>
                        <td class="imgContainer">
                            <img class="buildingPrev" src="${srcLinks.getBuilding(meta.asset_id)}">
                            ${await Tooltips.SizeTimeRoadData(meta)}
                        </td>
                        <td class="buildingTTtable">
                            ${await Tooltips.BuildingData(meta,era,allies, eff)}
                        </td>
                    </tr>
                </table>
            </div>`
        setTimeout(()=>{
            $(".handleOverflow").each((index,e)=>{
                let w= ((e.scrollWidth - e.parentNode.clientWidth) || 0)
                if (w<0)
                    e.style["animation-name"]="unset"
                else 
                    e.style.width = w + "px";
            })
        },100)
        return h
    },

    // compare building stats (for era or upgrade comparison)
    BuildingsSideBySide: async (entries) => {
        if (!entries?.length) return

        let vw = Math.max(document.documentElement.clientWidth || 0, window.innerWidth || 0)
        let limit = Math.floor(vw/330)
        let head = ``
        let body = ``

        for (let entry of entries) {
            let meta = FH.Main.CityEntities[entry.id]
            if (!meta) continue
            let era = entry.era || FH.CurrentEra
            let eff = entry.eff ? Math.round(entry.eff) : null
            let effText = eff ? `(${FH.t("Boxes.Kits.Efficiency")}: ${eff})` : ''
            let name = meta.name + (entry.label ? ` - ${entry.label}` : '')
            let upgrades = Kits.UpgradeSpan(entry.id)

            if (entries.length <= limit) {
                head += `
                    <td class="buildingTTcolumn">
                        <h2>
                            <span>${name}  ${effText}</span>
                            ${upgrades}
                        </h2>
                    </td>`
                body += `
                    <td class="buildingTTcolumn">
                        ${await Tooltips.BuildingData(meta, era, null, eff)}
                        <table class="HXBuilding">
                            <tr><th>${FH.t("Boxes.Tooltip.Building.size+time")}</th></tr>
                            <tr><td>${await Tooltips.SizeTimeRoadData(meta)}</td></tr>
                        </table>
                    </td>`
            } else {
                head += `<tr style="text-wrap-mode:nowrap"><td><span style="font-weight:600">${name}</span></td><td>  ${effText}</td><td>${upgrades}</td></tr>`
            }
        }

        let h = `<div class="buildingTT"><table class="foe-table">`
        h += entries.length <= limit ? `<tr>${head}</tr><tr>${body}</tr>` : head
        h += `</table></div>`

        setTimeout(()=>{
            $(".handleOverflow").each((index,e)=>{
                let w= ((e.scrollWidth - e.parentNode.clientWidth) || 0)
                if (w<0)
                    e.style["animation-name"]="unset"
                else
                    e.style.width = w + "px";
            })
        },100)
        return h
    },
    genericEval: (rew) => {
        let [x1,amount,name] = rew.name.match(/^([+\-]?\d*)x? (.*)$/)||["",1,rew.name]
        amount = Number(amount)
        let icon = ""
        let fragment = ""
        if (rew.iconAssetName=="icon_fragment") {
            icon = srcLinks.icons(rew.assembledReward?.iconAssetName||rew.assembledReward?.subType)
            name = name.replace(/Fragments? of/,"").replace(/.*?'(.*?)'.*/,"$1") + ' (' + rew.requiredAmount + ')' 
            fragment = srcLinks.icons("icon_tooltip_fragment")
        } else if (rew.type=="unit") {

            name = /nextera/i.test(rew.id)? "of next era" : ""
            
            icon = srcLinks.icons(rew.subType=="rogue"?"rogue":(
                rew.subType.includes("champion")?"chivalry":
                Unit.Types.filter(x=>x.unitTypeId==rew.subType)[0].unitClass
                ))
        } else
            icon = srcLinks.icons(rew.iconAssetName)
        
        return {icon:icon,amount:amount,name:name,fragment:fragment}
    },  
    BuildingData:async (meta,onlyEra=null,allies=null, efficiency=null)=>{
        if (onlyEra && Array.isArray(onlyEra)) {
            allies = [].concat(onlyEra)
            onlyEra = null
        }
        let numberWithCommas = (x) => {
			if (!x) return ""
			return x.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
		};
        let minEra = onlyEra||"BronzeAge";
        let maxEra = onlyEra || (
            meta.components ? 
            Technologies.EraNames[Math.max(...Object.keys(meta.components).map(x=>Technologies.Eras[x]))] : 
            Technologies.EraNames[Math.max(...(meta?.entity_levels?.map(x=>x.era)||[Technologies.EraNames[Technologies.getMaxEra()]]).map(x=>Technologies.Eras[x]))]
        )

        let resMapper = (res,group="other") => {
            let m={
                goods:{
                    era_goods:"all_goods_of_age",
                    random_good_of_next_age:"next_age_random_goods",
                    random_good_of_previous_age:"random_goods_of_previous_age",
                    random_good_of_age:"random_goods_chest",
                    random_good_of_age_1:"random_goods_chest",
                    random_good_of_age_2:"random_goods_chest",
                    random_good_of_age_3:"random_goods_chest",
                    each_special_goods_up_to_age:"special_goods",
                },
                treasury_goods:{
                    era_goods:"treasury_goods",
                    all_goods_of_age:"treasury_goods",
                    all_goods_of_next_age:"treasury_goods_of_next_age",
                    all_goods_of_previous_age:"treasury_goods_of_previous_age",
                    random_good_of_age: "treasury_goods",
                }
            }
            return m?.[group]?.[res]||res
        }
    
        let span = (x,withHighlight=false) => `<span ${withHighlight ? `class="${x>0 ? "positive" : "negative"}"`:''}>${numberWithCommas(x)}</span>`;
        let longSpan = (x) => `<div class="overflowBox"><span class="handleOverflow">${x}</span></div>`
        let range = (x,y,withHighlight=false) => span(x,withHighlight) + (x!=y ?`&nbsp;-&nbsp;`+ span(y,withHighlight):``);
        let formatTime = (x) => {
            let min=Math.floor(x/60)
            let sec = x-min*60
            let hour=Math.floor(min/60)
            min -= hour*60
            let day=Math.floor(hour/24)
            hour -= day*24
            let time = sec + "s"
            if (min>0) time= min+(sec>0?":"+(sec>9?sec:"0"+sec):"")+"m"
            if (hour>0) time = hour+(sec+min>0 ? ":"+(min>9?min:"0"+min)+(sec>0?":"+(sec>9?sec:"0"+sec):""):"")+"h"
            if (day>0) time = day + (hour+sec+min>0 ? (hour>9?hour:"0"+hour) + (sec+min>0 ? ":"+(min>9?min:"0"+min)+(sec>0?":"+(sec>9?sec:"0"+sec):""):""):"")+"d"
            return time
        }
        
        let capFirsts = (s) => {
            return s.replace("_"," ").replace(/(\b[a-z](?!\s))/g, function(x){return x.toUpperCase();});
        }

        let feature = {
            "all":"",
            "battleground":"_gbg",
            "guild_expedition":"_gex",
            "guild_raids":"_gr"
        }
        let ascend = "",
            era = "",
            set = "",
            info = "",
            ally = "",
            provides = "",
            prods = "",
            costs = "",
            traits = "";

        if (meta.components) {
            
            let levels=meta.components
            let motMod = "",
                polMod = "",
                ifMot = `<span class="ifMot">${srcLinks.icons("when_motivated")}</span>`;

            if (levels?.AllAge?.socialInteraction?.interactionType) {
                if (levels?.AllAge?.socialInteraction?.interactionType === "motivate") {
                    motMod = `<span class="ifMot">${srcLinks.icons("reward_x2")+FH.t("Boxes.Tooltip.Building.when")+srcLinks.icons("when_motivated")}</span>`
                    traits+=`<tr><td><span style="width:24px; margin-right:3px; text-align:center">${srcLinks.icons("when_motivated")}</span>${FH.t("Boxes.Tooltip.Building.canMotivate")}</td></tr>`
                }
                else if (levels?.AllAge?.socialInteraction?.interactionType === "polish") {
                    polMod = `<span class="ifMot">${srcLinks.icons("reward_x2")+"when"+srcLinks.icons("when_motivated")}</span>`
                    traits+=`<tr><td><span style="width:24px; margin-right:3px; text-align:center">${srcLinks.icons("when_motivated")}</span>${FH.t("Boxes.Tooltip.Building.canPolish")}</td></tr>`
                }
            }
            //Chains
            let chain = levels?.AllAge?.chain
            let chainMin = levels?.[minEra]?.chain
            let chainMax = levels?.[maxEra]?.chain
            if (chain?.chainId) {
                let ChainMeta=(FH.Main.BuildingChains?.[chain?.chainId]||FH.Main.BuildingChains?.[chain?.chainId.toLowerCase()])
                set = srcLinks.icons(chain?.chainId) + ChainMeta.name
                if (!ChainMeta.cityEntityIds.includes(meta.id)) set+= '</td></tr><tr><td style="text-wrap-mode:wrap;font-size:90%">' + chain.description
            }
            //Traits
            for (let a of meta.abilities||[]) {
                if (a.__class__==="BuildingPlacementAbility") {
                    if (a.gridId === "cultural_outpost") {
                        era=`<img src=${srcLinks.get(`/outpost/gui/${a.content}/shared/reward_chest_badge_${a.content}.png`,true)}> ${capFirsts(a.content)}`
                    }
                    if (a.gridId === "era_outpost") {
                        era=`<img src=${srcLinks.get(`/shared/icons/achievements/achievement_icons_space_age_${a.content}.png`,true)}> ${capFirsts(a.content)}`
                    }
                }
                if (a.__class__==="AffectsEnvironmentAbility" && a.action?.type==="add_unique_inhabitant")
                    traits += `<tr><td><img class="inhabitant" src="${srcLinks.get(`/city/inhabitants/${a.action.animationId}/${a.action.animationId}_south_00.png`,true)}">◄ ${FH.t("Boxes.Tooltip.Building.addInhabitant")} (${capFirsts(a.action.animationId)})</td></tr>`
            }
            if (levels?.AllAge?.environmentEffect?.effects) {
                for (let e of levels?.AllAge?.environmentEffect?.effects||[]) {
                    if (e.type === "add_unique_inhabitant")
                        traits += `<tr><td><img class="inhabitant" src="${srcLinks.get(`/city/inhabitants/${e.name}/${e.name}_south_00.png`,true)}">◄ ${FH.t("Boxes.Tooltip.Building.addInhabitant")} (${capFirsts(e.name)})</td></tr>`
                }
            }
            if (levels?.AllAge?.cityLimit) {
                traits+=`<tr><td>${srcLinks.icons("icon_unique_building")}${FH.t("Boxes.Tooltip.Building.isUnique")} (${Object.values(FH.Main.CityMapData).filter(x => FH.Main.CityEntities?.[x.cityentity_id]?.components?.AllAge?.cityLimit?.buildingFamily == levels?.AllAge?.cityLimit?.buildingFamily).length+"/"+FH.Main.BuildingFamilyLimits?.[levels?.AllAge?.cityLimit?.buildingFamily] || 1})</td></tr>`
            }
            const flagList = {        
                4:  ["icon_age",         "upgradesAutomatically"],
                32: ["icon_fsp_disabled","fspDisabled"],
            }
            let f = meta?.components?.AllAge?.flags?.flags || 0
            for (let [bit, [icon, label]] of Object.entries(flagList)) {
                if (f & bit) traits+=`<tr><td>${srcLinks.icons(icon)}${FH.t("Boxes.Tooltip.Building."+label)}</td></tr>`
            }  
            for (let r of levels.AllAge?.ally?.rooms || []) {
                let allydata = null
                for (a of allies||[]) {
                    allydata = FH.Main.Allies.getAllieData(a)
                    if (r.allyType === allydata.type && (!r.rarity?.value || r.rarity?.value === allydata.rarity)) break
                    allydata = null
                }
                ally += `<tr><td>${srcLinks.icons("historical_allies_slot_tooltip_icon_" + (allydata ? "full" :"empty"))}<div>${FH.Main.Allies.types[r.allyType]?.name + (r.rarity?.value ? (" ("+FH.t("Boxes.Productions.AllyRarity."+r.rarity?.value)+")"):"")}`
                if (allydata) {
                    ally+=`<div class="allyName"><span>${FH.Main.Allies.meta[allydata.allyId]?.name}</span><span>(${FH.t("Boxes.Productions.AllyRarity."+allydata.rarity)} - ${FH.t("General.Level")} ${allydata.level})</span></div>`
                    //productions:
                    for (b of allydata.currentLevel?.boosts||allydata.boosts||[]) {
                        ally+=`${srcLinks.icons(b.type+feature[b.targetedFeature])} ${b.value + Boosts.percent(b.type)}`
                    }

                }
                ally+=`</div></td></tr>`
            }

            if (levels.AllAge.eraRequirement?.era && era =="") {
                era = srcLinks.icons("era") + " " + FH.t("Eras."+(Technologies.Eras[levels.AllAge.eraRequirement?.era]))
            }

            let efficiencyDifference = null

            if (levels?.AllAge?.limited?.config?.expireTime) {
                if (efficiency) {
                    let ratings = Productions.rateBuildings([meta.id,levels.AllAge.limited.config.targetCityEntityId],true,era)?.map(x=>Math.round(100 * x?.rating?.totalScore)||0)
                    efficiencyDifference = ratings[0]-ratings[1] //Eff1-Eff2 = efficiencyDifference = efficiency - efficiencyAfter --> effAfter = efficiency - efficiencyDifference
                }
                ascend += `<tr><td class="limited">${srcLinks.icons("limited_building_downgrade") + FH.Main.CityEntities[levels.AllAge.limited.config.targetCityEntityId].name} (${FH.t("Boxes.Tooltip.Building.after")} ${formatTime(levels.AllAge.limited.config.expireTime)})${efficiencyDifference ? " → "+FH.t("Boxes.Kits.Efficiency")+": " + (efficiency - efficiencyDifference): ""}</td></tr>`
            }   

            if (await CityBuildings.canAscend(meta.id)) {
                let ascendedId=(await CityMap.AscendingBuildings)[meta.id]
                if (efficiency) {
                    let ratings = Productions.rateBuildings([meta.id,ascendedId],true,era)?.map(x=>Math.round(100 * x?.rating?.totalScore)||0)
                    //console.log(JSON.stringify(ratings) )
                    efficiencyDifference = ratings[0]-ratings[1]
                }
                ascend += `<tr><td class="limited">${srcLinks.icons("limited_building_upgrade") + FH.Main.CityEntities[ascendedId].name}${efficiencyDifference ? " → "+FH.t("Boxes.Kits.Efficiency")+": " + (efficiency - efficiencyDifference) :""}</td></tr>`

            }

            let minRes = Object.assign(structuredClone(levels.AllAge?.staticResources?.resources?.resources||{}),levels?.[minEra]?.staticResources?.resources?.resources||{});
            let maxRes = Object.assign(structuredClone(levels.AllAge?.staticResources?.resources?.resources||{}),levels?.[maxEra]?.staticResources?.resources?.resources||{});

            for ([resource,amount] of Object.entries(minRes)) {
                provides+=`<tr><td>${srcLinks.icons(resource)+" "+ range(amount,maxRes[resource],true)}</td></tr>`
            }
            if (levels.AllAge?.happiness?.provided) {
                provides+=`<tr><td>${srcLinks.icons("happiness")+" "+ span(levels.AllAge?.happiness?.provided,true) + polMod}</td></tr>`
            } 
            if (levels?.[minEra]?.happiness?.provided && levels[maxEra]?.happiness?.provided) {
                provides+=`<tr><td>${srcLinks.icons("happiness") + " " + range(levels?.[minEra]?.happiness?.provided,levels[maxEra]?.happiness?.provided,true) + polMod}</td></tr>`
            }


            if (levels.AllAge?.multiplyCollection) {
                let mc = levels.AllAge?.multiplyCollection
                provides+=`<tr><td>${srcLinks.icons("reward_x" + mc.factor) + " " + mc.charges + " (" + mc.chance+"%)"}</td></tr>`
            }


            for (let [i,b] of Object.entries(levels.AllAge?.boosts?.boosts||[])){
                provides+=`<tr><td>${srcLinks.icons(b.type+feature[b.targetedFeature]) + " " + span(b.value) + Boosts.percent(b.type)}</td></tr>`
            }
            
            for (let [i,b] of Object.entries(levels?.[minEra]?.boosts?.boosts||[])){
                provides+=`<tr><td>${srcLinks.icons(b.type+feature[b.targetedFeature]) + " " + range(b.value,levels[maxEra]?.boosts?.boosts[i].value) + Boosts.percent(b.type)}</td></tr>`
            }
            
            let pCount = levels?.[minEra]?.production?.options?.length || levels.AllAge?.production?.options?.length  || 0
            
            minLookup=Object.assign(structuredClone(levels?.[minEra]?.lookup?.rewards||{}),levels?.AllAge?.lookup?.rewards)
            minProductions = levels?.[minEra]?.production?.options||levels.AllAge.production?.options||[]
            maxLookup=Object.assign(structuredClone(levels?.[maxEra]?.lookup?.rewards||{}),levels?.AllAge?.lookup?.rewards)
            maxProductions = levels?.[maxEra]?.production?.options||levels.AllAge.production?.options||[]
            for (let [oIndex,option] of Object.entries(minProductions)) {
                let t = pCount>1 ? "&nbsp;in " + formatTime(option.time): ""
                for (let [pIndex,product] of Object.entries(option.products)) {
                    if (product.type == "resources") {
                        for (let [res,amount] of Object.entries(product.playerResources?.resources||{})) {
                            if (amount !=0) {
                                prods+=`<tr><td>${srcLinks.icons(resMapper(res,"goods")) + range(amount,maxProductions?.[oIndex]?.products?.[pIndex]?.playerResources?.resources?.[res]) + (res == "each_special_goods_up_to_age" ?"&nbsp;" + FH.t("Boxes.Tooltip.Building.perEra"):"") + t + ((["supplies","coins","money"].includes(res) && !product.onlyWhenMotivated) ? motMod : "") + (product.onlyWhenMotivated?ifMot:"")}</td></tr>`
                            }
                        }
                    }
                    if (product.type == "guildResources") {
                        for (let [res,amount] of Object.entries(product.guildResources?.resources||{})) {
                            if (amount !=0) 
                                prods+=`<tr><td>${srcLinks.icons(resMapper(res,"treasury_goods")) + range(amount,maxProductions?.[oIndex]?.products?.[pIndex]?.guildResources?.resources?.[res])+t + (product.onlyWhenMotivated?ifMot:"")}</td></tr>`
                        }
                    }
                    if (product.type == "unit") {
                        if (product.amount !=0) {
                            let iconId= (product.unitTypeId=="rogue"?"rogue":(
                                         product.unitTypeId.includes("champion")?"chivalry":
                                         Unit.Types.filter(x=>x.unitTypeId==product.unitTypeId)[0].unitClass
                                         ))
                            prods+=`<tr><td>${srcLinks.icons(iconId) + range(product.amount,maxProductions?.[oIndex]?.products?.[pIndex].amount)+t + (product.onlyWhenMotivated?ifMot:"")}</td></tr>`
                        }
                    }
                    if (product.type == "genericReward") {
                        let rewBA=Tooltips.genericEval(minLookup[product.reward.id])
                        let rewMax=Tooltips.genericEval(maxLookup[maxProductions?.[oIndex]?.products?.[pIndex]?.reward?.id])
                        
                        if (rewBA.icon+rewBA.name==rewMax.icon+rewMax.name) {
                            prods+=`<tr><td class="isGeneric">${rewBA.icon + range(rewBA.amount,rewMax.amount) + rewBA.fragment + longSpan(rewBA.name) + t + (product.onlyWhenMotivated ? ifMot : "")}</td></tr>`
                        } else {
                            prods+=`<tr><td class="isGeneric">${rewBA.icon + span(rewBA.amount) + rewBA.fragment + longSpan(rewBA.name) + " - " + rewMax.icon + span(rewMax.amount) + rewMax.fragment + longSpan(rewMax.name) + t + (product.onlyWhenMotivated ? ifMot : "")}</td></tr>`
                        }
                    }
                    if (product.type=="random") {
                        prods+=`<tr><td><table class="randomProductions">`
                        for (let [rIndex,random] of Object.entries(product.products)){
                            prods+=`<tr><td>`
                            if (random.product.type == "resources") {
                                for (let [res,amount] of Object.entries(random.product.playerResources?.resources||{})) {
                                    if (amount !=0) 
                                        prods+=srcLinks.icons(resMapper(res,"goods")) + range(amount,maxProductions?.[oIndex]?.products?.[pIndex]?.products?.[rIndex]?.product?.playerResources?.resources?.[res]) + (res == "each_special_goods_up_to_age" ?"&nbsp;" + FH.t("Boxes.Tooltip.Building.perEra"):"")
                                }
                            }
                            if (random.product.type == "guildResources") {
                                for (let [res,amount] of Object.entries(random.product.guildResources?.resources||{})) {
                                    if (amount !=0) 
                                        prods+=srcLinks.icons(resMapper(res,"treasury_goods")) + range(amount,maxProductions?.[oIndex]?.products?.[pIndex]?.products?.[rIndex]?.product?.guildResources?.resources?.[res])
                                }
                            }
                            if (random.product.type == "unit") {
                                if (random.product.amount !=0) {
                                    let iconId= (random.product.unitTypeId=="rogue"?"rogue":(
                                                random.product.unitTypeId.includes("champion")?"chivalry":
                                                Unit.Types.filter(x=>x.unitTypeId==random.product.unitTypeId)[0].unitClass
                                                ))
                                    prods+=srcLinks.icons(iconId) + range(random.product.amount,maxProductions?.[oIndex]?.products?.[pIndex?.products?.[rIndex]?.product].amount)
                                }
                            }
                            if (random.product.type == "genericReward") {
                                let rewBA=Tooltips.genericEval(minLookup[random.product.reward.id])
                                let rewMax=Tooltips.genericEval(maxLookup[maxProductions?.[oIndex]?.products?.[pIndex]?.products?.[rIndex]?.product?.reward?.id])
                                
                                if (rewBA.icon+rewBA.name==rewMax.icon+rewBA.name) {
                                    prods+=rewBA.icon + range(rewBA.amount,rewMax.amount) + rewBA.fragment + longSpan(rewBA.name)
                                } else {
                                    prods+=rewBA.icon + span(rewBA.amount) + rewBA.fragment + longSpan(rewBA.name) + " - " + rewMax.icon + span(rewMax.amount) + rewMax.fragment + longSpan(rewMax.name)
                                }
                            }
                            prods+=`<span class="dropChance">${Math.floor(random.dropChance*100)}%</td></tr>`
                        }
                        prods+=`</table>${(product.onlyWhenMotivated ? ifMot : "")}</td></tr>`
                    }
                }
            }
            
            for ([resource,amount] of Object.entries(levels.AllAge?.buildResourcesRequirement?.cost?.resources||{})) {
                if (amount>0) costs += `<div>${srcLinks.icons(resource) + " " + span(amount)}</div>`
            }
            //Chain Productions
            let first=true
            for (let b of chain?.config?.bonuses||[]) {
                if (Object.values(b.boosts).length>0) {
                    if (first) {
                        provides+='<tr><td style="text-wrap-mode:wrap;">' + chain.description+"</td></tr>"
                        first=false
                    }
                    provides+=`<tr><td>${b.level + "x" + srcLinks.icons(chain.chainId)} ► `
                    provides+=srcLinks.icons(b.boosts[0].type+feature[b.boosts[0].targetedFeature]) + " " + span(b.boosts[0].value) + Boosts.percent(b.boosts[0].type)
                    provides+=`</td></tr>`

                } 
                if (Object.values(b.productions||[]).length>0){
                    if (first) {
                        prods+='<tr><td style="text-wrap-mode:wrap;">' + chain.description+"</td></tr>"
                        first=false
                    }
                    for (let [pIndex,product] of Object.entries(b.productions||[])) {
                        if (product.type == "resources") {
                            for (let [res,amount] of Object.entries(product.playerResources?.resources||{})) {
                                if (amount !=0) 
                                    prods+=`<tr><td>${b.level + "x" + srcLinks.icons(chain.chainId)} ► ${srcLinks.icons(resMapper(res,"goods")) + span(amount) + (res == "each_special_goods_up_to_age" ?"&nbsp;" + FH.t("Boxes.Tooltip.Building.perEra"):"")}</td></tr>`
                            }
                        }
                        if (product.type == "guildResources") {
                            for (let [res,amount] of Object.entries(product.guildResources?.resources||{})) {
                                if (amount !=0) 
                                    prods+=`<tr><td>${b.level + "x" + srcLinks.icons(chain.chainId)} ► ${srcLinks.icons(resMapper(res,"treasury_goods")) + span(amount)}</td></tr>`
                            }
                        }
                        if (product.type == "unit") {
                            if (product.amount !=0) {
                                let iconId= (product.unitTypeId=="rogue"?"rogue":(
                                            product.unitTypeId.includes("champion")?"chivalry":
                                            Unit.Types.filter(x=>x.unitTypeId==product.unitTypeId)[0].unitClass
                                            ))
                                prods+=`<tr><td>${b.level + "x" + srcLinks.icons(chain.chainId)} ► ${srcLinks.icons(iconId) + span(product.amount)}</td></tr>`
                            }
                        }
                        if (product.type == "genericReward") {
                            let rewBA=Tooltips.genericEval(minLookup[product.reward.id])
                            //let rewMax=Tooltips.genericEval(maxLookup[maxProductions?.[oIndex]?.products?.[pIndex]?.reward?.id])
                            
                            prods+=`<tr><td class="isGeneric">${b.level + "x" + srcLinks.icons(chain.chainId)} ► ${rewBA.icon + span(rewBA.amount) + rewBA.fragment + longSpan(rewBA.name)}</td></tr>`
                        }
                    }
                }
            }
            for (let [i,b] of Object.entries(chainMin?.config?.bonuses||[])) {
                for (j in Object.keys(b.boosts)) {
                    if (first) {
                        provides+='<tr><td style="text-wrap-mode:wrap;">' + chain.description+"</td></tr>"
                        first=false
                    }
                    provides+=`<tr><td>${b.level + "x" + srcLinks.icons(chain.chainId)} ► `
                    provides+=srcLinks.icons(b.boosts[j].type+feature[b.boosts[j].targetedFeature]) + " " + range(b.boosts[j].value,chainMax?.config?.bonuses[i].boosts[j].value) + Boosts.percent(b.boosts[0].type)
                    provides+=`</td></tr>`

                } 
                for (let [pIndex,product] of Object.entries(b.productions||[])) {
                    if (first) {
                        prods+='<tr><td style="text-wrap-mode:wrap;">' + chain.description+"</td></tr>"
                        first=false
                    }
                    if (product.type == "resources") {
                        for (let [res,amount] of Object.entries(product.playerResources?.resources||{})) {
                            if (amount !=0) 
                                prods+=`<tr><td>${b.level + "x" + srcLinks.icons(chain.chainId)} ► ${srcLinks.icons(resMapper(res,"goods")) + range(amount,chainMax?.config?.bonuses[i].productions[pIndex].playerResources?.resources?.[res]) + (res == "each_special_goods_up_to_age" ?"&nbsp;" + FH.t("Boxes.Tooltip.Building.perEra"):"")}</td></tr>`
                        }
                    }
                    if (product.type == "guildResources") {
                        for (let [res,amount] of Object.entries(product.guildResources?.resources||{})) {
                            if (amount !=0) 
                                prods+=`<tr><td>${b.level + "x" + srcLinks.icons(chain.chainId)} ► ${srcLinks.icons(resMapper(res,"treasury_goods")) + range(amount,chainMax?.config?.bonuses[i].productions[pIndex].guildResources?.resources?.[res])}</td></tr>`
                        }
                    }
                    if (product.type == "unit") {
                        if (product.amount !=0) {
                            let iconId= (product.unitTypeId=="rogue"?"rogue":(
                                        product.unitTypeId.includes("champion")?"chivalry":
                                        Unit.Types.filter(x=>x.unitTypeId==product.unitTypeId)[0].unitClass
                                        ))
                            prods+=`<tr><td>${b.level + "x" + srcLinks.icons(chain.chainId)} ► ${srcLinks.icons(iconId) + range(product.amount,chainMax?.config?.bonuses[i].productions[pIndex].amount)}</td></tr>`
                        }
                    }
                    if (product.type == "genericReward") {
                        let rewBA=Tooltips.genericEval(minLookup[product.reward.id])
                        let rewMax=Tooltips.genericEval(maxLookup[chainMax?.config?.bonuses?.[i]?.productions?.[pIndex]?.reward?.id] ?? minLookup[product.reward.id])
                        
                        prods+=`<tr><td class="isGeneric">${b.level + "x" + srcLinks.icons(chain.chainId)} ► ${rewBA.icon + range(rewBA.amount,rewMax.amount) + rewBA.fragment + longSpan(rewBA.name)}</td></tr>`
                    }
                }
            }
        } 
        else {
            
            let levels = Object.assign({},...(meta?.entity_levels?.map(x=>({[x.era]:x}))||[]))
            
            if (levels?.[minEra]) {
                maxEra = Technologies.EraNames[Math.max(...Object.keys(levels).map(x=>Technologies.Eras[x]))]
            }
            let motMod = "",
                polMod = "",
                boosts = "",
                abilityList={},
                ifMot = `<span class="ifMot">${srcLinks.icons("when_motivated")}</span>`
                 
            for (let a of meta.abilities||[]) {
                if (a.__class__=="BuildingPlacementAbility") {
                    if (a.gridId == "cultural_outpost") {
                        era=`<img src=${srcLinks.get(`/outpost/gui/${a.content}/shared/reward_chest_badge_${a.content}.png`,true)}> ${capFirsts(a.content)}`
                    }
                    if (a.gridId == "era_outpost") {
                        era=`<img src=${srcLinks.get(`/shared/icons/achievements/achievement_icons_space_age_${a.content}.png`,true)}> ${capFirsts(a.content)}`
                    }
                }
                if (a.__class__=="ChainStartAbility") {
                    set =srcLinks.icons(a.chainId) + FH.Main.BuildingChains[a.chainId].name + '</td></tr><tr><td style="text-wrap-mode:wrap;">' + a.description
                }
                if (a.__class__=="ChainLinkAbility") {
                    set =srcLinks.icons(a.chainId) + FH.Main.BuildingChains[a.chainId].name
                }
                if (a.__class__=="BuildingSetAbility") {
                    set =srcLinks.icons(a.setId) + FH.Main.BuildingSets[a.setId].name
                }
                if (a.__class__=="PolishableAbility") {
                    traits+=`<tr><td><span style="width:24px; margin-right:3px; text-align:center">${srcLinks.icons("when_motivated")}</span>${FH.t("Boxes.Tooltip.Building.canPolish")}</td></tr>`
                    polMod = `<span class="ifMot">${srcLinks.icons("reward_x2")+FH.t("Boxes.Tooltip.Building.when")+srcLinks.icons("when_motivated")}</span>`
                }
                if (a.__class__ == "MotivatableAbility") {
                    traits+=`<tr><td><span style="width:24px; margin-right:3px; text-align:center">${srcLinks.icons("when_motivated")}</span>${FH.t("Boxes.Tooltip.Building.canMotivate")}</td></tr>`
                    motMod = `<span class="ifMot">${srcLinks.icons("reward_x2")+FH.t("Boxes.Tooltip.Building.when")+srcLinks.icons("when_motivated")}</span>`
                }
                if (a.__class__ == "AddCoinsToSupplyProductionWhenMotivatedAbility") {
                    motMod = `<span class="ifMot">${"+"+srcLinks.icons("money")+FH.t("Boxes.Tooltip.Building.when")+srcLinks.icons("when_motivated")}</span>`
                }
                if (a.__class__=="NotPlunderableAbility") {
                    traits+=`<tr><td>`+srcLinks.icons("eventwindow_plunder_repel") + FH.t("Boxes.Tooltip.Building.noPlunder")+`</td></tr>`                   
                }
                if (a.__class__=="AffectedByLifeSupportAbility") {
                    traits+=`<tr><td>`+srcLinks.icons("life_support") + FH.t("Boxes.Tooltip.Building.lifeSupport")+`</td></tr>`                   
                }
                if (a.__class__=="DisplayInfoTextAbility") {
                    info += a.text
                }
                if (a.__class__=="AffectsEnvironmentAbility" && a.action?.type=="add_unique_inhabitant") 
                    traits += `<tr><td><img class="inhabitant" src="${srcLinks.get(`/city/inhabitants/${a.action.animationId}/${a.action.animationId}_south_00.png`,true)}">◄ ${FH.t("Boxes.Tooltip.Building.addInhabitant")} (${capFirsts(a.action.animationId)})</td></tr>`
                if (a.boostHints){
                    for (let b of a.boostHints||[]){
                        if (b.boostHintEraMap?.AllAge) {
                            boosts+=`<tr><td>${srcLinks.icons(b.boostHintEraMap.AllAge.type+feature[b.boostHintEraMap.AllAge.targetedFeature]) + " " + span(b.boostHintEraMap.AllAge.value) + Boosts.percent(b.boostHintEraMap.AllAge.type)}</td></tr>`
                        }
                        if (b.boostHintEraMap?.[minEra] && b.boostHintEraMap?.[maxEra]) {
                            boosts+=`<tr><td>${srcLinks.icons(b.boostHintEraMap?.[minEra].type+feature[b.boostHintEraMap?.[minEra].targetedFeature]) + " " + range(b.boostHintEraMap?.[minEra].value,b.boostHintEraMap[maxEra].value) + Boosts.percent(b.boostHintEraMap?.[minEra].type)}</td></tr>`
                        }
                    }
                }
                if (!abilityList[a.__class__]) abilityList[a.__class__]=[]
                abilityList[a.__class__].push(a)                
            }

            if (meta?.requirements?.min_era && meta?.requirements?.min_era != "MultiAge" && era =="") {
                era = `${srcLinks.icons("era") + " " + FH.t("Eras."+(Technologies.Eras[meta.requirements.min_era]))}`
            }
            
            if (meta.provided_population || meta.required_population) {
                provides+=`<tr><td>${srcLinks.icons("population")+" "+ span((meta.provided_population||0) - (meta.required_population||0),true)}</td></tr>`
            } else if ((levels?.[minEra]?.provided_population && levels?.[maxEra]?.provided_population)||(levels?.[minEra]?.required_population && levels?.[maxEra]?.required_population)) {
                provides+=`<tr><td>${srcLinks.icons("population") + " " + range((levels?.[minEra].provided_population||0)-(levels?.[minEra].required_population||0),(levels?.[maxEra].provided_population||0)-(levels?.[maxEra].required_population||0),true)}</td></tr>`
            }
            if (meta.provided_happiness) {
                provides+=`<tr><td>${srcLinks.icons("happiness")+" "+ span((meta.provided_happiness||0),true)}</td></tr>`
            } else if ((levels?.[minEra]?.provided_happiness && levels?.[maxEra]?.provided_happiness)) {
                provides+=`<tr><td>${srcLinks.icons("happiness") + " " + range(levels?.[minEra].provided_happiness||0,levels?.[maxEra].provided_happiness||0,true) + polMod}</td></tr>`
            }

            if (levels?.[minEra]?.ranking_points && levels?.[maxEra]?.ranking_points) {
                provides+=`<tr><td>${srcLinks.icons("rank") + " " + range(levels?.[minEra].ranking_points,levels?.[maxEra].ranking_points)}</td></tr>`
            }

            for ([resource,amount] of Object.entries(meta?.static_resources?.resources||{})) {
                if (amount>0) provides+=`<tr><td>${srcLinks.icons(resource)+" "+ span(amount)}</td></tr>`
            }
            
            if (meta.available_products) {
                if (levels?.[minEra]?.produced_money && levels?.[maxEra]?.produced_money) {
                    prods+=`<tr><td>${srcLinks.icons("money") + range(levels?.[minEra].produced_money,levels?.[maxEra].produced_money) + motMod}</td></tr>`
                }
                if (levels?.[minEra]?.clan_power && levels?.[maxEra]?.clan_power) {
                    prods+=`<tr><td>${srcLinks.icons("clan_power") + range(levels?.[minEra].clan_power,levels?.[maxEra].clan_power) + motMod}</td></tr>`
                }

                for (let p of meta.available_products) {
                    for (let [res,amount] of Object.entries(p.product?.resources||{})) {
                        if (res=="money" && levels?.[minEra]?.produced_money) continue
                        let t=(meta?.available_products?.length!=1) ? "&nbsp;in "+formatTime(p.production_time): ""
                        
                        if (amount !=0) 
                            prods+=`<tr><td>${srcLinks.icons(resMapper(res,"goods")) + span(amount)+t + motMod}</td></tr>`
                        else
                            prods+=`<tr><td>${srcLinks.icons(resMapper(res,"goods")) + range(levels?.[minEra].production_values[p.production_option-1].value,levels?.[maxEra].production_values[p.production_option-1].value)+t + motMod}</td></tr>`
                    }
                    if (p.unit_class) {
                        prods+=`<tr><td>${srcLinks.icons(p.unit_class) + p.name}</td></tr>`
                    }
                }
                for (let a of abilityList.AddResourcesAbility||[]) {
                    for (let [res,amount] of Object.entries(a.additionalResources?.[minEra]?.resources||{})) {
                        if (amount !=0) 
                            prods+=`<tr><td>${srcLinks.icons(resMapper(res,"goods")) + range(a.additionalResources?.[minEra].resources[res],a.additionalResources[maxEra].resources[res])}</td></tr>`
                    }
                    for (let [res,amount] of Object.entries(a.additionalResources?.AllAge?.resources||{})) {
                        if (amount !=0) 
                            prods+=`<tr><td>${srcLinks.icons(resMapper(res,"goods")) + span(amount)}</td></tr>`
                        }
                }
                for (let a of abilityList.AddResourcesToGuildTreasuryAbility||[]) {
                    for (let [res,amount] of Object.entries(a.additionalResources?.[minEra]?.resources||{})) {
                        if (amount !=0) 
                            prods+=`<tr><td>${srcLinks.icons(resMapper(res,"treasury_goods")) + range(a.additionalResources?.[minEra].resources[res],a.additionalResources[maxEra].resources[res])}</td></tr>`
                    }
                    for (let [res,amount] of Object.entries(a.additionalResources?.AllAge?.resources||{})) {
                        if (amount !=0) 
                            prods+=`<tr><td>${srcLinks.icons(resMapper(res,"treasury_goods")) + span(amount)}</td></tr>`
                        }
                }
                for (let a of abilityList.AddResourcesWhenMotivatedAbility||[]) {
                    for (let [res,amount] of Object.entries(a.additionalResources?.[minEra]?.resources||{})) {
                        if (amount !=0) 
                            prods+=`<tr><td>${srcLinks.icons(resMapper(res,"goods")) + range(a.additionalResources?.[minEra].resources[res],a.additionalResources[maxEra].resources[res])+ifMot}</td></tr>`
                    }
                    for (let [res,amount] of Object.entries(a.additionalResources?.AllAge?.resources||{})) {
                        if (amount !=0) 
                            prods+=`<tr><td>${srcLinks.icons(resMapper(res,"goods")) + span(amount)+ifMot}</td></tr>`
                        }
                }
                for (let a of abilityList.RandomUnitOfAgeWhenMotivatedAbility||[]) {
                        prods+=`<tr><td>${srcLinks.icons("military")+(a.amount||1)+ifMot}</td></tr>`
                }
                for (let a of abilityList.RandomBlueprintWhenMotivatedAbility||[]) {
                        prods+=`<tr><td>${srcLinks.icons("blueprint")+(a.amount||1)+ifMot}</td></tr>`
                }
                for (let a of abilityList.RandomChestRewardAbility||[]) {
                    prods+=`<tr><td><table class="randomProductions">`
                    for (let [id,rew] of Object.entries(a.rewards?.[minEra]?.possible_rewards)) {
                        prods+=`<tr><td>`
                        let asset = rew?.reward?.type=="resource" ? rew.reward.subType : rew.reward.iconAssetName
                        amountBA=rew.reward?.totalAmount||rew.reward?.amount
                        amountMax=a.rewards?.[maxEra]?.possible_rewards?.[id]?.reward?.totalAmount||a.rewards?.[maxEra]?.possible_rewards?.[id]?.reward.amount
                        if (rew.reward.type=="chest" && rew.reward?.possible_rewards?.[0]?.reward?.type=="good") {
                            asset = "goods"
                            amountBA = rew.reward?.possible_rewards?.[0]?.reward?.amount||amountBA
                            amountMax = a.rewards?.[maxEra]?.possible_rewards?.[id]?.reward?.possible_rewards?.[0]?.reward?.amount||amountMax
                        }
                        prods+=srcLinks.icons(asset) + range(amountBA,amountMax)                    
                        prods+=`<span class="dropChance">${rew.drop_chance}%</span></td></tr>`

                    }
                    prods+=`</table></td></tr>`
                }
                
            }
            for (let a of abilityList.BonusOnSetAdjacencyAbility||[]) {
                for (let b of a.bonuses) {
                    if (Object.values(b.boost).length>0) {
                        boosts+=`<tr><td>${b.level + "x" + srcLinks.icons(a.setId)} ► `
                        if (b.boost.AllAge) {
                            boosts+=srcLinks.icons(b.boost.AllAge.type+feature[b.boost.AllAge.targetedFeature]) + " " + span(b.boost.AllAge.value) + Boosts.percent(b.boost.AllAge.type)
                        }
                        if (b.boost?.[minEra] && b.boost[maxEra]) {
                            boosts+=srcLinks.icons(b.boost?.[minEra].type+feature[b.boost?.[minEra].targetedFeature]) + " " + range(b.boost?.[minEra].value,b.boost[maxEra].value) + Boosts.percent(b.boost?.[minEra].type)
                        }
                        boosts+=`</td></tr>`
                    } else {
                        prods+=`<tr><td>${b.level + "x" + srcLinks.icons(a.setId)} ► `
                        if (b.revenue?.AllAge) {
                            let [res,amount] = Object.entries(b.revenue?.AllAge?.resources)[0]
                            prods+=srcLinks.icons(resMapper(res,"goods")) + span(amount)
                        }
                        if (b.revenue?.[minEra] && b.revenue?.[maxEra]) {
                            let [res,amount] = Object.entries(b.revenue?.[minEra]?.resources)[0]
                            prods+=srcLinks.icons(resMapper(res,"goods")) + range(amount,b.revenue?.[maxEra].resources[res])
                        }
                        prods+=`</td></tr>`
                    }
                }
            }
            first=true
            for (let a of abilityList.ChainLinkAbility||[]) {
                for (let b of a.bonuses) {
                    if (Object.values(b.boost).length>0) {
                        if (first) {
                            boosts+='<tr><td style="text-wrap-mode:wrap;">' + a.description+"</td></tr>"
                            first=false
                        }
                        boosts+=`<tr><td>${b.level + "x" + srcLinks.icons(a.chainId)} ► `
                        if (b.boost.AllAge) {
                            boosts+=srcLinks.icons(b.boost.AllAge.type+feature[b.boost.AllAge.targetedFeature]) + " " + span(b.boost.AllAge.value) + Boosts.percent(b.boost.AllAge.type)
                        }
                        if (b.boost?.[minEra] && b.boost[maxEra]) {
                            boosts+=srcLinks.icons(b.boost?.[minEra].type+feature[b.boost?.[minEra].targetedFeature]) + " " + range(b.boost?.[minEra].value,b.boost[maxEra].value) + Boosts.percent(b.boost?.[minEra].type)
                        }
                        boosts+=`</td></tr>`

                    } else {
                        if (first) {
                            prods+='<tr><td style="text-wrap-mode:wrap;">' + a.description+"</td></tr>"
                            first=false
                        }
                        prods+=`<tr><td>${b.level + "x" + srcLinks.icons(a.chainId)} ► `
                        if (b.revenue?.AllAge) {
                            let [res,amount] = Object.entries(b.revenue?.AllAge?.resources)[0]
                            prods+=srcLinks.icons(resMapper(res,"goods")) + span(amount)
                        }
                        if (b.revenue?.[minEra] && b.revenue?.[maxEra]) {
                            let [res,amount] = Object.entries(b.revenue?.[minEra]?.resources)[0]
                            prods+=srcLinks.icons(resMapper(res,"goods")) + range(amount,b.revenue?.[maxEra].resources[res])
                        }
                        prods+=`</td></tr>`
                    }
                }
            }
            for ([resource,amount] of Object.entries(meta?.requirements?.cost?.resources||{})) {
                if (amount>0) costs += `<div>${srcLinks.icons(resource) + " " + span(amount)}</div>`
            }
            provides=provides+boosts
        }
        let pCount = meta.components?.[minEra]?.production?.options?.length || meta.components?.AllAge?.production?.options?.length  || meta.available_products?.length || 0;
        let pTime = meta.components?.[minEra]?.production?.options?.[0]?.time || meta.components?.AllAge?.production?.options?.[0]?.time || meta.available_products?.[0]?.production_time || 0;
        
        return `
            <table class="HXBuilding">
                ${ascend != "" ? ascend : ""}
                ${era != "" ? "<tr><td>" + era + "</td></tr>" : ""}
                ${set != "" ? "<tr><td>" + set + "</td></tr>" : ""}
                ${info != "" ? '<tr><td style="text-wrap-mode:wrap;">' + info + "</td></tr>" : ""}
                ${ally!="" ? `<tr><th>${FH.t("Boxes.Tooltip.Building.allyRooms")}</th></tr>`+ally : ""}
                ${provides!="" ? `<tr><th>${FH.t("Boxes.Tooltip.Building.provides")}</th></tr>`+provides : ""}
                ${prods!="" ? `<tr><th>${FH.t("Boxes.Tooltip.Building.produces")} ${pCount==1 ? "("+formatTime(pTime)+")":""}</th></tr>`+prods : ""}
                ${costs !="" ? `<tr><th>${FH.t("Boxes.Tooltip.Building.costs")}</th></tr><tr><td class="multiCol">`+costs+`</td></tr>` : ""}
                ${traits != "" ? `<tr><th>${FH.t("Boxes.Tooltip.Building.traits")}</th></tr>`+traits:""}
            </table>`
    },
    SizeTimeRoadData: async (meta) => {
        let formatTime = (x) => {
            let min=Math.floor(x/60)
            let sec = x-min*60
            let hour=Math.floor(min/60)
            min -= hour*60
            let day=Math.floor(hour/24)
            hour -= day*24
            let time = sec + "s"
            if (min>0) time= min+(sec>0?":"+(sec>9?sec:"0"+sec):"")+"m"
            if (hour>0) time = hour+(sec+min>0 ? ":"+(min>9?min:"0"+min)+(sec>0?":"+(sec>9?sec:"0"+sec):""):"")+"h"
            if (day>0) time = day + (hour+sec+min>0 ? (hour>9?hour:"0"+hour) + (sec+min>0 ? ":"+(min>9?min:"0"+min)+(sec>0?":"+(sec>9?sec:"0"+sec):""):""):"")+"d"
            return time
        }
        let data = meta.components?.AllAge;
        let x = data?.placement?.size?.x || meta.width || 0;
        let y = data?.placement?.size?.y || meta.length || 0;
        let time = data?.constructionTime?.time || meta.construction_time || 0;
        let roadLevel = (data ? 
            data.streetConnectionRequirement?.requiredLevel || 0 :
            meta.requirements?.street_connection_level || 0);
        return out =`
            <div class="sizeTimeRoad">
                <div>
                    ${srcLinks.icons("size")} ${y+"x"+x}
                </div>
                <div>
                    ${srcLinks.icons("icon_time")} ${formatTime(time)}
                </div>
                <div class="roadTT">
                    ${roadLevel == 2 ? srcLinks.icons("street_required") + " " + FH.t("Boxes.Tooltip.Building.road2") :
                    roadLevel == 1 ? srcLinks.icons("road_required") + " " + FH.t("Boxes.Tooltip.Building.road") :
                    `<img class="game-cursor" src="${srcLinks.get("/shared/gui/buffbar/buffbar_icon_buff_unconnected.png", true)}"> ${FH.t("Boxes.Tooltip.Building.noroad")}`}
                </div>
            </div>`;
    }
}


//QI Actions

FH.proxy.addCustomHandler('ResourcesUpdated', () => {
	QIActions.count = FH.RessourceStock.guild_raids_action_points || 0
});

FH.proxy.addHandler('ResourceService', 'getPlayerAutoRefills', (data, postData) => {
	QIActions.setNext(data.responseData.resources.guild_raids_action_points)
});

FH.proxy.addCustomHandler('ActiveMapUpdated',()=>{
	if (FH.ActiveMap==="guild_raids") {
		$('#QIActions').show();
	} else {
		$('#QIActions').hide();
	}
})

FH.proxy.addHandler('ResourceService', 'getResourceDefinitions', (data, postData) => {
    QIActions.hourlyBase = FH.Goods.Data?.["guild_raids_action_points"]?.abilities?.autoRefill?.refillAmount || 0;
});


let QIActions = {
	count:0,
	next:null,
	last:null,
    hourlyBase:5000,
    capacity:200000,

	setNext:(time)=>{
		let timer=3600000
		let hourly = QIActions.hourlyBase + Boosts.Sums["guild_raids_action_points_collection"] 

		if (time) { 
			timer = (time-FH.GameTime.get()+3600)*1000
			QIActions.last = time
		} else {
			let amount = Math.floor((moment().unix() - QIActions.last + 10)/3600)
			QIActions.count = Math.min(QIActions.count + amount*hourly,QIActions.capacity)
			QIActions.last += 3600*amount
			timer = (QIActions.last - moment().unix() + 3600)*1000
		} 

		if (QIActions.next) clearTimeout(QIActions.next)
		
		QIActions.next = setTimeout(QIActions.setNext,timer)

	},

	TT:()=>{
		let hourly = QIActions.hourlyBase + Boosts.Sums["guild_raids_action_points_collection"]
        while (QIActions.last < moment().unix() - 3600) QIActions.last += 3600
		let fullAt = Math.ceil((QIActions.capacity + (Boosts.Sums["guild_raids_action_points_capacity"]||0) - QIActions.count)/hourly)*3600 + QIActions.last
		let next = QIActions.last + 3600
		while (next < moment().unix()) next += 3600

		tooltip=`<div style="text-align:center">`
        tooltip+=`<h1>${FH.t("Global.BoxTitle")}</h1>`
		tooltip+=`<p style="margin: 3px">${srcLinks.icons("guild_raids_action_points")}&nbsp;${FH.HTML.Format(hourly)} ${moment.unix(next).fromNow()}</p>`
		tooltip+=`<h2>${FH.t("Boxes.QIActions.FullAt")}</h2>`
		tooltip+=`<p>${FH.DateFormat.format(moment.unix(fullAt), 'dateTimeLong')}</p></div>`

		return tooltip
	},

    setCapacity:(cap)=>{
        QIActions.capacity=cap;
    }
}

//QI current Stock indicator upon collection
let activeQIProductions = {};
let currentQIUnits = {};
let QIExpansionCosts = [];
let tempQIGoods = {};

let showQIStock = (content, part) =>{
    $('#QICollectionTooltip').remove();
    $(` <span id="QICollectionTooltip" style="--x:${Tooltips.mousePosition.x}px;--y:${Tooltips.mousePosition.y}px;${part ? "--filled:"+Math.floor(part * 100)+"%;":""}">
            ${content}
        </span>`).appendTo("body").fadeOut(5000, function(){ $(this).remove();})
    return;
}

FH.proxy.addCustomHandler('CityMapUpdated',()=>{
    if (FH.ActiveMap !== "guild_raids") return;
    Object.values(CityMap?.guild_raids?.data || {}).forEach(b => {
        if (!(FH.Main.CityEntities[b.cityentity_id]?.components?.AllAge?.production?.options?.length > 1)) return; //only military & goods
        activeQIProductions[b.id] = b;
    })
})

FH.proxy.addCustomHandler("test",()=>{
    setTimeout(() => {
        let good="guild_raids_rope"
        showQIStock(`${FH.t("Boxes.Tooltip.CurrentStock")}:${srcLinks.icons(good)} ${FH.RessourceStock[good]}${QIExpansionCosts[0]? " / " + QIExpansionCosts[0]:""}`,0.66);
    }, 1000);
})

FH.proxy.addHandler('ArmyUnitManagementService','getArmyInfo',(data, postData)=>{
    if (postData[0].requestData[0]?.battleType !== "guild_raids") return;
    currentQIUnits = Object.assign({},...data.responseData.counts.map(x=>({[x.unitTypeId]:x})))
})

FH.proxy.addHandler('CityMapService', 'getCityMap', (data, postData)=>{
    if (data.responseData.gridId !== "guild_raids") return;
    QIExpansionCosts = (data.responseData.tilesets || []).filter(x=>x.type==="selectablePrice").map(x=>Object.values(x?.requirements?.cost?.resources || {})[0]);
})

FH.proxy.addHandler('CityMapService', 'placeExpansion', (data, postData)=>{
    if (FH.ActiveMap !== "guild_raids") return;
    if (postData?.[0]?.requestData?.[0]?.type !== "selectablePrice") return; //premium expansions are not from interest
    QIExpansionCosts.shift();
})

FH.proxy.addRequestHandler('CityProductionService', 'pickupProduction', (postData) => {
    if (FH.ActiveMap !== "guild_raids") return;
    let buildings = postData?.requestData?.[0];
    for (let buildingId of buildings) {
        let b = activeQIProductions[buildingId];
        if (!b) continue;
        let product = activeQIProductions[b.id]?.state?.productionOption?.products?.[0]
        let good = Object.keys(product?.playerResources?.resources || {})[0]
        if (["ProductionFinishedState","ProducingState"].includes(activeQIProductions[b.id]?.state.__class__)) { //product was collected
            if (good) {//goods
                tempQIGoods[good] = (tempQIGoods[good] || 0) + product.playerResources.resources[good]
                let part = (QIExpansionCosts[0] ? ((FH.RessourceStock[good] || 0) + tempQIGoods[good]) / QIExpansionCosts[0] : 0);
                showQIStock(`${FH.t("Boxes.Tooltip.CurrentStock")}:${srcLinks.icons(good)} ${(FH.RessourceStock[good] || 0) + tempQIGoods[good]}${QIExpansionCosts[0]? " / " + QIExpansionCosts[0]:""}`, part)   
            } else if (product.type === "unit") { //units
                if (!currentQIUnits[product.unitTypeId]) currentQIUnits[product.unitTypeId] = {}
                currentQIUnits[product.unitTypeId].producedSince = (currentQIUnits[product.unitTypeId].producedSince || 0) + product.amount;
                showQIStock (`${FH.t("Boxes.Tooltip.CurrentStock")}: <img alt="" src="${srcLinks.getReward(product.unitTypeId.replace("guild_raids_",""))}"> ${(currentQIUnits[product.unitTypeId]?.unattached || 0) + (currentQIUnits[product.unitTypeId]?.producedSince ||0)}${!currentQIUnits[product.unitTypeId]?.unattached ? "+?":""}`)
            }
        } 
    }
});

FH.proxy.addRequestHandler('CityProductionService', 'startProduction', (postData) => {
    if (FH.ActiveMap !== "guild_raids") return;
    let building = postData?.requestData?.[0];
    let prodOption = postData?.requestData?.[1];
    if (!CityMap.guild_raids?.data?.[building]) return;    
    let product = FH.Main.CityEntities?.[CityMap.guild_raids.data[building].cityentity_id]?.components?.AllAge?.production?.options?.[prodOption]?.products?.[0]
    if (!product) return;

    let good = Object.keys(product?.playerResources?.resources || {})[0]
    let unit = product.type === "unit" ? product.unitTypeId : undefined;
    let amount = product?.playerResources?.resources[good] || product.amount;
    
    if (good) {//goods
        let part = (QIExpansionCosts[0] ? ((FH.RessourceStock[good] || 0) + amount) / QIExpansionCosts[0] : 0);
        showQIStock(`${FH.t("Boxes.Tooltip.CurrentStock")}:${srcLinks.icons(good)} ${(FH.RessourceStock[good] || 0) + amount}${QIExpansionCosts[0]? " / " + QIExpansionCosts[0]:""}`, part)   
    } else if (product.type === "unit") { //units
        showQIStock (`${FH.t("Boxes.Tooltip.CurrentStock")}: <img alt="" src="${srcLinks.getReward(product.unitTypeId.replace("guild_raids_",""))}"> ${(currentQIUnits[product.unitTypeId]?.unattached || 0) + (currentQIUnits[product.unitTypeId]?.producedSince ||0) + amount}${!currentQIUnits[product.unitTypeId]?.unattached ? "+?":""}`)
    }
});

FH.proxy.addCustomHandler('ResourcesUpdated', ()=>{
    tempQIGoods = {};
})

//GBG Rewards Stream
FH.proxy.addHandler('RewardService', 'collectReward', async (data, postData) => {
	if (!Settings.GetSetting("ShowGBGRewards")) return
    if (!Array.isArray(data.responseData)) return
	var [rewards, rewardIncidentSource] = data.responseData; 
    if (rewardIncidentSource!=="battlegrounds_conquest" && rewardIncidentSource!=="guild_expedition_reward_notification") return
    
    for (let reward of rewards) {
        let rew = Tooltips.genericEval(reward);
        $(`<span>${reward.amount.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")} ${rew.fragment}${rew.icon}</span>`).appendTo("#RewardsList").fadeOut(10000, function(){ $(this).remove();})
    }

});

Tooltips.init();
Tooltips.addCallback("building", Tooltips.buildingTT);
Tooltips.addCallback("QIActions", QIActions.TT);
Tooltips.addCallback("portraitTT", (e) =>FH.Main.Allies.portraitTT(e));																	   
FH.Tooltips = {
	deactivate: Tooltips.deactivate,
	activate: Tooltips.activate,
	set: Tooltips.set,
	attach: Tooltips.attach,
	detach: Tooltips.detach,
	containerFor: Tooltips.containerFor,
	BuildingData: Tooltips.BuildingData,
	SizeTimeRoadData: Tooltips.SizeTimeRoadData,
	BuildingsSideBySide: Tooltips.BuildingsSideBySide,
	addCallback: Tooltips.addCallback
};
FH.QIActions = {setCapacity: QIActions.setCapacity};
}
