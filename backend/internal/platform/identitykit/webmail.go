package identitykit

import "strings"

// webmailBrands are mailbox providers that use one name under many country
// domains: yahoo.de, hotmail.it, live.nl.
var webmailBrands = map[string]bool{
	"gmail": true, "googlemail": true, "outlook": true, "hotmail": true, "live": true, "msn": true,
	"yahoo": true, "ymail": true, "rocketmail": true, "aol": true, "gmx": true, "yandex": true,
	"icloud": true, "proton": true, "protonmail": true, "tutanota": true, "zoho": true, "zohomail": true,
}

// webmailDomains are the other shared inboxes: free mail, and the addresses
// internet providers give their customers. Two strangers on comcast.net share
// nothing, two accounts on acme-corp.io probably share a desk.
var webmailDomains = domainSet(`
me.com mac.com pm.me mail.com email.com usa.com fastmail.com fastmail.fm hey.com duck.com tuta.com tuta.io
tutamail.com keemail.me mailfence.com posteo.de posteo.net mailbox.org disroot.org riseup.net hushmail.com
inbox.com lycos.com rediffmail.com mailinator.com guerrillamail.com 10minutemail.com yopmail.com temp-mail.org
qq.com foxmail.com 163.com 126.com yeah.net sina.com sina.cn sohu.com 139.com 189.cn 21cn.com aliyun.com
naver.com daum.net hanmail.net nate.com kakao.com docomo.ne.jp ezweb.ne.jp softbank.ne.jp nifty.com biglobe.ne.jp
comcast.net xfinity.com att.net sbcglobal.net bellsouth.net verizon.net cox.net charter.net spectrum.net
roadrunner.com rr.com twc.com earthlink.net juno.com netzero.net frontier.com centurylink.net optonline.net
optimum.net windstream.net embarqmail.com q.com
rogers.com bell.net sympatico.ca shaw.ca telus.net videotron.ca cogeco.ca
btinternet.com btopenworld.com sky.com talktalk.net virginmedia.com ntlworld.com blueyonder.co.uk tiscali.co.uk
plus.net plusnet.com o2.co.uk eircom.net
web.de freenet.de t-online.de arcor.de vodafone.de kabelmail.de online.de bluewin.ch hispeed.ch sunrise.ch
aon.at chello.at a1.net
orange.fr wanadoo.fr free.fr laposte.net sfr.fr neuf.fr bbox.fr numericable.fr aliceadsl.fr
libero.it virgilio.it tiscali.it alice.it tin.it tim.it fastwebnet.it inwind.it iol.it email.it
telefonica.net terra.es ono.com movistar.es sapo.pt telenet.be skynet.be proximus.be scarlet.be
ziggo.nl kpnmail.nl kpnplanet.nl planet.nl home.nl xs4all.nl hetnet.nl upcmail.nl casema.nl quicknet.nl
telia.com spray.se bredband.net comhem.se online.no getmail.no jubii.dk mail.dk stofanet.dk luukku.com suomi24.fi
wp.pl o2.pl onet.pl onet.eu op.pl interia.pl interia.eu poczta.fm gazeta.pl tlen.pl
seznam.cz email.cz centrum.cz atlas.cz post.cz volny.cz azet.sk centrum.sk zoznam.sk
freemail.hu citromail.hu t-online.hu abv.bg mail.bg dir.bg otenet.gr freemail.gr
mail.ru bk.ru list.ru inbox.ru internet.ru rambler.ru ya.ru ukr.net i.ua meta.ua inbox.lv mail.ee
walla.com walla.co.il netvision.net.il mynet.com
uol.com.br bol.com.br terra.com.br ig.com.br globo.com globomail.com r7.com oi.com.br prodigy.net.mx
bigpond.com bigpond.net.au optusnet.com.au iinet.net.au tpg.com.au internode.on.net dodo.com.au
xtra.co.nz slingshot.co.nz mweb.co.za telkomsa.net webmail.co.za vodamail.co.za
`)

func domainSet(list string) map[string]bool {
	set := map[string]bool{}
	for _, domain := range strings.Fields(list) {
		set[domain] = true
	}
	return set
}

// IsWebmailDomain reports whether domain is a public mailbox provider's, so an
// address on it says nothing about where its owner works.
func IsWebmailDomain(domain string) bool {
	brand, rest, _ := strings.Cut(domain, ".")
	// yahoo.de and yahoo.co.uk, but not yahoo.acme-corp.com.
	if webmailBrands[brand] && (!strings.Contains(rest, ".") || len(rest) <= len("com.br")) {
		return true
	}
	return webmailDomains[domain]
}
