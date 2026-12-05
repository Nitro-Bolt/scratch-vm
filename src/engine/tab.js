const uid = require('../util/uid');
const xmlEscape = require('../util/xml-escape');

class Tab {
    constructor (state) {
        state = state || {};
        this.id = state.id || uid();
        this.apply(state);
    }

    apply (state) {
        this.title = typeof state.title === 'string' ? state.title : 'New Tab';
        this.colour = typeof state.colour === 'string' ? state.colour : null;
        this.index = Number(state.index) || 0;
        this.cameraX = Number(state.cameraX) || 0;
        this.cameraY = Number(state.cameraY) || 0;
        this.blocks = Array.isArray(state.blocks) ? state.blocks.slice() :
            typeof state.blocks === 'string' && state.blocks.trim() ? state.blocks.trim().split(/\s+/) : [];
    }

    toXML () {
        return `<tab id="${xmlEscape(this.id)}" title="${xmlEscape(this.title)}" ` +
            `colour="${xmlEscape(this.colour || '')}" index="${xmlEscape(this.index)}" ` +
            `cameraX="${this.cameraX}" cameraY="${this.cameraY}" ` +
            `collapsed="${this.collapsed}" blocks="${xmlEscape(this.blocks.join(' '))}"></group>`;
    }
}

module.exports = Tab;
