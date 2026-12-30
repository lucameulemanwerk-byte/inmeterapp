/* Uitleg: volledige handleiding in de app, per onderwerp uitklapbaar en doorzoekbaar. */
{
'use strict';
const A = window.APP;
const { $, $$, esc, VIEWS } = A;

// [id, titel, voor wie ('i' inmeter, 'k' meekijker, 'a' allebei), inhoud (HTML, vaste tekst)]
const TOPICS = [
  ['start', 'Aan de slag', 'a', `
    <p>De app heeft twee soorten gebruikers:</p>
    <ul><li><b>Inmeter</b>: registreert het werk. Maakt foto's, checkt in en uit, scant DP's en maakt weekrapporten.</li>
    <li><b>Meekijker</b>: bijvoorbeeld de aannemer of planner. Ziet live alles van het team, maar kan niets wijzigen.</li></ul>
    <h4>Eerste keer</h4>
    <ol><li>Open de app en kies <b>Ik ben inmeter</b> of <b>Ik kijk mee</b>.</li>
    <li>Vul je naam, e-mail en een wachtwoord in (minstens 6 tekens).</li>
    <li>Kies <b>Ik heb een teamcode</b> en vul de code in die je van je werkgever kreeg. Of start een <b>nieuw team</b> voor je eigen bedrijf; dan ben jij de beheerder.</li>
    <li>De beheerder keurt je aanvraag goed. Tot die tijd zie je "wacht op goedkeuring".</li>
    <li>Na goedkeuring zie je direct alle projecten en DP's van je team.</li></ol>
    <p class="tip">Nieuw? Op het aanmeldscherm staat <b>Bekijk hoe het werkt</b>. Bij de eerste start krijg je een korte rondleiding met pijlen, en de eerste keer dat je een scherm opent wijst een wolkje de belangrijkste knop aan. Opnieuw bekijken kan hierboven met <b>Rondleiding starten</b>.</p>`],
  ['dag', 'Een werkdag in 4 stappen', 'i', `
    <ol><li><b>Aankomst op locatie.</b> Tik op de gele camera onderin en maak een foto. Kies <b>Incheck</b>. De werkdag wordt aangemaakt, de aankomsttijd ingevuld en je locatie vastgelegd.</li>
    <li><b>Bij elke DP.</b> Camera, foto, kies <b>DP-foto</b> en tik op de DP-code (of typ hem). De DP wordt <span class="hc groen">groen</span>: geüpload. De locatie van de foto komt op de DP.</li>
    <li><b>Tussendoor.</b> Kies <b>Werkfoto</b> voor overige foto's, bijvoorbeeld een situatie of obstakel.</li>
    <li><b>Klaar.</b> Camera, foto, kies <b>Uitcheck</b>. De eindtijd wordt ingevuld.</li></ol>
    <p>De app stelt zelf de logische keuze voor (geel gemarkeerd): 's ochtends Incheck, daarna DP-foto.</p>
    <p class="tip">Vergeten uit te checken? Na 17:30 zie je een melding op het startscherm. Die tijd stel je in bij Instellingen, Werkdag.</p>`],
  ['foto', "Foto's en GPS", 'i', `
    <p>Elke foto die je met de gele camera maakt krijgt onderin een balk met:</p>
    <ul><li>een satellietkaartje met pin;</li><li>plaats, provincie en land, en het adres;</li><li>Lat en Long (coördinaten);</li><li>dag, datum, tijd en tijdzone;</li><li>een notitie met soort foto, DP, project en je naam.</li></ul>
    <p>De coördinaten staan ook <b>in het fotobestand zelf</b> (EXIF), zodat Google Maps en andere programma's de plek herkennen.</p>
    <h4>Instellen</h4><p>Bij Instellingen, GPS-foto kies je wat er op de foto komt en of je hoge kwaliteit wilt.</p>
    <h4>Geen locatie op de foto?</h4>
    <ul><li>Zet <b>Locatie</b> aan op je telefoon (snelmenu bovenin).</li><li>Geef de app toestemming: Android-instellingen, Apps, InmeterApp, Machtigingen, Locatie: <b>Toestaan tijdens gebruik</b>.</li><li>Buiten en met zicht op de lucht is de locatie het nauwkeurigst. Binnen kan het een paar honderd meter afwijken.</li></ul>
    <p class="tip">Adres en kaartje hebben internet nodig. Zonder bereik staan coördinaten en tijd er wel op.</p>`],
  ['dp', "DP's en kleuren", 'a', `
    <p>Elke DP heeft een kleur:</p>
    <ul class="hl"><li><span class="hc rood">Rood</span> open: nog niet ingemeten.</li><li><span class="hc groen">Groen</span> geüpload: klaar.</li></ul>
    <h4>Status wijzigen</h4>
    <ul><li>Geüpload gaat vanzelf als je een DP-foto maakt of de DP op de werkdag zet.</li><li>Per ongeluk een verkeerde DP? Open hem op de DP-kaart en zet het vinkje Geüpload uit. Dan wordt hij weer rood.</li><li>Een DP die nog rood is, kun je op de DP-kaart ook met het vinkje rechts op geüpload zetten.</li></ul>
    <h4>DP's vooruit klaarzetten</h4>
    <p>Startscherm, <b>+ DP's</b>. Kies het project en plak de DP-codes, één per regel. Ze staan dan rood klaar op de DP-kaart en verschijnen als keuze bij de camera.</p>
    <p class="tip">Een DP-code met een bekend voorvoegsel (bijv. AL-) komt automatisch in het juiste project.</p>`],
  ['proj', 'Projecten', 'i', `
    <ol><li>Startscherm, <b>+ Project</b>. Geef een naam (bijv. Alkmaar) en een of meer voorvoegsels (bijv. AL).</li>
    <li>Voeg DP's toe met <b>+ DP's</b>.</li>
    <li>Kies bij Instellingen, Werkdag een <b>standaardproject</b>, dan wordt dat project automatisch gebruikt.</li></ol>
    <p>Projecten en DP's zijn <b>gedeeld met het hele team</b>: wat jij toevoegt, ziet je collega meteen.</p>`],
  ['kaart', 'DP-kaart', 'i', `
    <p>Op de DP-kaart zie je alle DP's als tegels in hun kleur.</p>
    <ul><li>Tik op <b>Project</b> boven de filters om een project te kiezen (bijv. Alkmaar of Groningen).</li><li>Filter op Alle, Open of Geüpload.</li><li>Tik op een DP voor de details: status, foto's, locatie en Google Maps.</li></ul>`],
  ['werkdag', 'Werkdag: tijden, km en verslag', 'i', `
    <p>Open de werkdag via het startscherm (<b>Werkdag openen</b>) of het archief.</p>
    <ul><li><b>Tijden</b>: vertrek thuis, aankomst, einde werk, vertrek locatie en aankomst thuis. Tik op <b>Nu</b> voor de huidige tijd of vul hem zelf in.</li>
    <li><b>Pauzes</b>: alleen pauzes die je toevoegt worden afgetrokken.</li>
    <li><b>Km</b>: vul de gereden kilometers in.</li>
    <li><b>DP's</b>: alle DP's van die dag, met status.</li>
    <li><b>Foto's</b>: per soort, met de GPS-camera of uit je galerij.</li>
    <li><b>Werkverslag</b>: kies het standaardverslag en pas het aan.</li>
    <li><b>PDF-dagrapport</b>: maakt een PDF. Elke nieuwe versie wordt apart bewaard; oude versies blijven staan tot je ze zelf verwijdert.</li></ul>`],
  ['week', 'Weekrapport en PDF', 'i', `
    <ol><li>Tab <b>Week</b>. Kies de week.</li><li>Controleer de dagen, uren, km en DP's.</li><li>Tik op <b>Weekrapport maken</b> voor de PDF, of exporteer naar Excel.</li></ol>
    <p>Tarieven (uur, reistijd, km, per DP) vul je in bij Instellingen. Alleen ingevulde tarieven komen op het weekrapport.</p>`],
  ['team', 'Team, teamcode en goedkeuren', 'a', `
    <h4>Elk bedrijf een eigen team</h4>
    <ol><li>De eerste van je bedrijf kiest bij het aanmelden <b>Nieuw team starten</b> en wordt beheerder.</li>
    <li>Bij Instellingen, Teams staat de <b>teamcode</b> (6 tekens). Tik op <b>Code delen</b> om een uitnodiging via WhatsApp of mail te sturen. Daar staat een <b>link</b> in: wie die opent, maakt een account en de teamcode staat al klaar.</li>
    <li>Collega's en meekijkers kiezen bij het aanmelden <b>Ik heb een teamcode</b> en vullen de code in.</li>
    <li>De beheerder keurt ze goed. Andere teams zien nooit iets van jouw team.</li></ol>
    <p>Code uitgelekt? Tik op <b>Nieuwe code</b>. De oude werkt dan niet meer; bestaande leden blijven in het team.</p>
    <h4>Meerdere teams (bijvoorbeeld Team 1 en Team 2)</h4>
    <ul><li>Als beheerder maak je bij Instellingen, Teams een <b>Nieuw team</b>. Je wordt daar beheerder van en de app wisselt meteen.</li>
    <li>Met <b>Wissel naar dit team</b> ga je naar een ander team. Projecten, DP's en Live horen bij het actieve team; je eigen werkdagen blijven altijd staan.</li>
    <li>Iedereen kan met een teamcode lid worden van nog een team. Je blijft in je huidige team werken tot de beheerder je toelaat.</li>
    <li>Per team zie je wie erin zit, met rol en of iemand beheerder is.</li></ul>
    <h4>Beheren</h4>
    <ul><li><b>Beheerder</b> keurt nieuwe leden goed bij Instellingen, Teams: <b>Goedkeuren</b> of <b>Weigeren</b>. Dat kan voor elk team waar je beheerder van bent, ook als je in een ander team werkt.</li>
    <li>Tik bij een lid op <b>Beheren</b>: maak meekijker of inmeter, maak beheerder, stel een tijdelijk wachtwoord in of haal iemand uit het team.</li>
    <li>Een team heeft altijd minstens één beheerder.</li>
    <li>Een beheerder kan zelf wisselen tussen inmeter en meekijker bij Instellingen, Account.</li></ul>
    <h4>Wat ziet wie?</h4>
    <ul><li>Projecten, DP's en hun status: het hele team.</li><li>Werkdagen met foto's, tijden en locaties: het hele team.</li><li>Je instellingen en tarieven: alleen jij.</li></ul>
    <p>Live delen zet je aan of uit bij Instellingen, Account.</p>`],
  ['chat', 'Chat met je team', 'a', `
    <p>Bericht sturen zonder WhatsApp. Alles blijft bij het werk en binnen je team.</p>
    <ul><li>Open de chat met het <b>chat-icoon</b> rechtsboven (telefoon) of <b>Chat</b> in het menu (computer en tablet).</li>
    <li><b>Teamchat</b>: iedereen in het actieve team leest mee. Tik op een naam voor een <b>privégesprek</b>; dat ziet alleen die persoon.</li>
    <li>Tik op het <b>foto-icoon</b> om een foto mee te sturen. Tik op een foto om hem groot te zien.</li>
    <li>Een eigen bericht intrekken: tik erop en kies <b>Intrekken</b>.</li>
    <li>Zonder bereik blijft je bericht klaarstaan en gaat het vanzelf als er weer verbinding is. Lukt het niet, tik dan op het bericht om opnieuw te sturen.</li>
    <li>Een rood bolletje toont ongelezen berichten.</li></ul>
    <p class="tip">Inmeters en meekijkers kunnen elkaar allebei een bericht sturen.</p>`],
  ['kijk', 'Meekijken (aannemer)', 'k', `
    <ul><li><b>Overzicht</b>: bovenaan hoeveel inmeters nu op locatie zijn, het aantal werkdagen, DP's en foto's. Daaronder per inmeter de in- en uitchecktijd met plaats, en per project de voortgang, de DP's van vandaag en de foto's.</li>
    <li>Wissel tussen <b>Vandaag</b> en <b>7 dagen</b>.</li>
    <li><b>Projecten</b>: tik op een project voor elke DP met status, datum, wie hem deed, foto's en Google Maps. Filter op Open of Geüpload, of zoek een DP-code.</li>
    <li><b>Foto's</b>: alle foto's, nieuwste eerst. Filter op persoon, project of soort (Incheck, DP, Uitcheck). Tik op een foto voor groot, met tijd, adres en Google Maps.</li></ul>
    <p class="tip">Alles werkt automatisch bij. Je hoeft niet te verversen.</p>`],
  ['offline', 'Zonder internet', 'a', `
    <p>Alles wordt eerst op je telefoon bewaard. Zonder bereik werk je gewoon door. Zodra er weer verbinding is, stuurt de app alles door.</p>
    <ul><li>Bovenin zie je de status: <b>Gesynchroniseerd</b>, of hoeveel er nog wacht.</li><li>Foto's met "lokaal" zijn nog niet verstuurd.</li><li>Instellingen, Opslag: <b>Nu synchroniseren</b> en <b>Back-up</b>.</li></ul>
    <p class="tip">Verwijder de app niet zolang er nog iets wacht, anders gaat dat verloren.</p>`],
  ['faq', 'Veelgestelde vragen', 'a', `
    <dl class="faq">
    <dt>De camera opent niet.</dt><dd>Geef toestemming voor de camera: Android-instellingen, Apps, InmeterApp, Machtigingen, Camera.</dd>
    <dt>Ik zie "wacht op goedkeuring".</dt><dd>De beheerder moet je nog toelaten. Vraag het hem; je gaat daarna vanzelf verder.</dd>
    <dt>Ik heb de verkeerde soort foto gekozen.</dt><dd>Open de werkdag, tik op de foto en wijzig Type of DP.</dd>
    <dt>Ik heb in- of uitcheck te laat gedaan.</dt><dd>Open de werkdag en pas de tijd aan bij Tijdregistratie.</dd>
    <dt>Kan ik een foto verwijderen?</dt><dd>Ja, open de foto en kies Verwijderen. De app vraagt altijd eerst om bevestiging.</dd>
    <dt>Ik zie de projecten van mijn collega niet.</dt><dd>Controleer of je bent ingelogd, of je in hetzelfde team actief bent (Instellingen, Teams) en internet hebt.</dd>
    <dt>Wachtwoord vergeten?</dt><dd>Tik bij inloggen op <b>Wachtwoord vergeten?</b> en vul je e-mail in; je krijgt een herstelmail. Geen mail? Vraag de beheerder van je team om een tijdelijk wachtwoord (Instellingen, Teams, Beheren).</dd>
    <dt>Hoe verwijder ik mijn account?</dt><dd>Instellingen, Account, <b>Account verwijderen</b> (meekijkers: Account). Je account, werkdagen, foto's en instellingen worden definitief verwijderd. Projecten en DP's van het team blijven staan.</dd>
    <dt>Wat gebeurt er met mijn gegevens?</dt><dd>Lees de <a href="#privacy">privacyverklaring</a>. Kort: alleen je eigen team ziet je werk, locatie wordt alleen bij een foto vastgelegd, en niets wordt verkocht.</dd>
    </dl>`],
];

function render(el, q, who) {
  const viewer = !!(window.CLOUD && window.CLOUD.viewer);
  const list = TOPICS.filter(([, t, w, html]) => (who === 'a' || w === 'a' || w === who) && (!q || (t + ' ' + html.replace(/<[^>]+>/g, ' ')).toLowerCase().includes(q)));
  $('#hp-list', el).innerHTML = list.length ? list.map(([id, t, w, html], i) => `<details class="hp" id="hp-${id}"${q || i === 0 ? ' open' : ''}><summary><span>${esc(t)}</span><small>${w === 'i' ? 'inmeter' : w === 'k' ? 'meekijker' : ''}</small></summary><div class="hp-b">${html}</div></details>`).join('') : '<p class="mut">Niets gevonden. Probeer een ander woord.</p>';
  return viewer;
}
VIEWS.privacy = {
  mount(el) {
    const viewer = !!(window.CLOUD && window.CLOUD.viewer);
    el.innerHTML = `<div class="ov privacy"><a class="back" href="${viewer ? '#account' : '#instellingen'}">‹ Terug</a><header class="ov-h"><div><h1>Privacyverklaring</h1></div></header><div class="panel"><div class="pb">${window.PRIVACY_HTML || ''}</div></div></div>`;
  },
};
VIEWS.hulp = {
  mount(el) {
    const viewer = !!(window.CLOUD && window.CLOUD.viewer);
    this.who = viewer ? 'k' : 'i';
    el.innerHTML = `<div class="ov"><a class="back" href="${viewer ? '#account' : '#instellingen'}">‹ Terug</a><header class="ov-h"><div><h1>Uitleg</h1><p class="mut">Hoe de app werkt, stap voor stap.</p></div><div class="row"><button class="btn" id="hp-hints">Wolkjes opnieuw tonen</button><button class="btn pri" id="hp-tour">Rondleiding starten</button></div></header>
      <div class="tp-tools"><div class="seg" id="hp-who"><button data-w="i">Inmeter</button><button data-w="k">Meekijker</button><button data-w="a">Alles</button></div><input id="hp-q" type="search" placeholder="Zoek in de uitleg, bijv. locatie of geüpload"></div>
      <div id="hp-list"></div></div>`;
    $('#hp-hints', el).addEventListener('click', () => { try { Object.keys(localStorage).filter((k) => k.startsWith('gw-hint-')).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* */ } window.APP.toast('De wolkjes verschijnen weer als je een scherm opent'); });
    $('#hp-tour', el).addEventListener('click', () => { location.hash = viewer ? 'team' : 'dashboard'; setTimeout(() => window.TOUR && window.TOUR.start(true), 700); });
    const draw = () => { $$('#hp-who button', el).forEach((b) => b.classList.toggle('on', b.dataset.w === this.who)); render(el, $('#hp-q', el).value.trim().toLowerCase(), this.who); };
    $$('#hp-who button', el).forEach((b) => b.addEventListener('click', () => { this.who = b.dataset.w; draw(); }));
    $('#hp-q', el).addEventListener('input', draw);
    draw();
  },
};
}
