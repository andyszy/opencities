import { chicago, historicLA, honolulu, losAngeles, newOrleans, newYork, newYorkHistoric, sanFrancisco, waikiki } from './america.js';
import { europe } from './europe.js';
import { americas } from './americas.js';
import { asia } from './asia.js';
import { neighbourhoods } from './neighbourhoods.js';
import { berlin, generic, hongKong, korea, london, paris, tokyo } from './world.js';
import { dimensions, needed, paint, svg } from './drawing.js';
import { load } from './fonts.js';
export { abbreviate, styleFor } from './names.js';
const styles = {
    'san-francisco': sanFrancisco, 'new-york': newYork, 'new-york-historic': newYorkHistoric, 'los-angeles': losAngeles,
    london, 'new-orleans': newOrleans, korea, paris, berlin, tokyo, 'hong-kong': hongKong,
    waikiki, honolulu, chicago, generic, 'los-angeles-historic': historicLA,
    ...europe, ...americas, ...asia, ...neighbourhoods,
};
function layout(style, sign) {
    if (!sign.name.trim())
        throw new RangeError('A street name is required');
    return styles[style](sign);
}
export function measure(style, sign) {
    return dimensions(layout(style, sign));
}
export function fontsFor(style, sign) {
    return needed(layout(style, sign));
}
export function loadFonts(style, sign, options) {
    return load(fontsFor(style, sign), options);
}
export function draw(ctx, style, sign, size) {
    paint(ctx, layout(style, sign), size);
}
export function toSVG(style, sign) {
    return svg(layout(style, sign));
}
