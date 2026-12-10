// Canva export as the exact composition; accessible native buttons supply its
// behavior. No gameplay state, preferences or progress are changed by selection.
(function (game) {
    'use strict';
    const $=id=>document.getElementById(id),root=$('cafe');
    if(!root?.classList){game.menuSkin={show(){}};return;}
    const stage=$('canvaStage'),board=$('canvaMenu'),image=$('canvaMenuArt'),deck=$('canvaTouchActions');
    const hits=[...stage.querySelectorAll('button')],touch=[...deck.querySelectorAll('button')],tops=[538,630,714,798];
    let selected=0,active=false,compact=false;
    function select(index){
        selected=index;root.style.setProperty('--menu-selection-top',(tops[index]/1080*100)+'%');
        for(const b of [...hits,...touch])b.setAttribute('data-selected',String(Number(b.dataset.menuIndex)===index));
    }
    function fit(){
        compact=Math.min(innerWidth,innerHeight*16/9)<1084;
        root.setAttribute('data-menu-compact',String(compact));
        root.style.setProperty('--menu-deck',compact?(innerWidth>=600?'60px':'112px'):'0px');
        deck.hidden=!compact;
        hits.forEach(b=>{b.tabIndex=compact?-1:0;if(compact)b.setAttribute('aria-hidden','true');else b.removeAttribute('aria-hidden');});
    }
    const actions=[()=>$('menuStart').click(),()=>game.ui.cafeRoutes(),()=>$('menuSettings').click(),()=>$('menuCredits').click()];
    for(const button of [...hits,...touch]){
        const index=Number(button.dataset.menuIndex);
        button.addEventListener('pointerenter',()=>{if(!game.uiPolish.busy)select(index);});
        button.addEventListener('focus',()=>{if(!game.uiPolish.busy)select(index);});
        button.onclick=()=>{select(index);actions[index]();};
    }
    window.addEventListener('keydown',event=>{
        if(!active||game.state.state!=='menu'||!$('cafe-dialog').hidden)return;
        const key=event.key.toLowerCase();let index;
        if(['arrowdown','arrowright'].includes(key))index=(selected+1)%4;
        else if(['arrowup','arrowleft'].includes(key))index=(selected+3)%4;
        else if(key==='home')index=0;else if(key==='end')index=3;
        if(index!==undefined){event.preventDefault();select(index);(compact?touch:hits)[index].focus({preventScroll:true});}
    });
    window.addEventListener('resize',fit);
    function fallback(){active=false;board.hidden=true;root.removeAttribute('data-menu-skin');root.removeAttribute('data-menu-controls');}
    function activate(){
        if(image.naturalWidth!==1920||image.naturalHeight!==1080){fallback();return;}
        active=true;board.hidden=false;root.setAttribute('data-menu-skin','canva');fit();select(0);
    }
    image.onload=activate;image.onerror=fallback;image.src='assets/main-menu.png';
    // Optional clean control-area backing. The complete PNG remains the visual
    // source for its logo/tagline/art and exact original raster lettering.
    const clean=new Image();clean.onload=()=>{
        if(clean.naturalWidth===1920&&clean.naturalHeight===1080){
            $('canvaMenuSurface').style.backgroundImage='url("assets/main-menu-background.png")';
            $('canvaMenuSurface').style.backgroundSize=(1920/592*100)+'% '+(1080/354*100)+'%';
            $('canvaMenuSurface').style.backgroundPosition=(80/(1920-592)*100)+'% '+(538/(1080-354)*100)+'%';
        }
    };clean.src='assets/main-menu-background.png';
    const textures=['menu-surface.png','menu-selection.png','menu-labels.png'].map(name=>{
        const im=new Image();im.onload=()=>{if(textures.every(i=>i.complete&&i.naturalWidth>0))root.setAttribute('data-menu-controls','ready');};
        im.onerror=()=>root.removeAttribute('data-menu-controls');im.src='assets/'+name;return im;
    });
    game.menuSkin={show(){if(active){fit();select(0);}},get active(){return active;},get status(){return{active,compact,selected,controls:root.getAttribute('data-menu-controls')==='ready'};}};
})(window.CoffeeGame);
