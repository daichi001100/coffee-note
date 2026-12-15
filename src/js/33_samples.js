/* ==========================================================================
   サンプル。記録がまだ 1 件もないときだけ画面に出す見本で、保存はしない。
   最初の記録を保存すると自動で消える。
   ========================================================================== */
let _samples = null, _samplesKey = '';

function sampleRecords() {
  const key = S.settings.lang + todayStr();
  if (_samples && _samplesKey === key) return _samples;
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth() + 1, today = now.getDate();
  const cur = d => `${y}-${pad2(m)}-${pad2(Math.min(d, today))}`;
  const ago = (k, d) => dateStr(new Date(y, m - 1 - k, d));
  const ja = S.settings.lang === 'ja';
  const rows = [
    [cur(6),'08:15','ET','エチオピア イルガチェフェ','Ethiopia Yirgacheffe','近所の焙煎所','Neighborhood roaster','bean','light','medium',15,92,[['00:35',40],['01:00',120],['01:10',80]],5,[1,5,2,5,4],'ジャスミンの香りが立って、冷めてもおいしい。','Jasmine aroma that holds up as it cools.','Heirloom','Kochere',1800,true],
    [cur(4),'14:30','ET','エチオピア シダモ ナチュラル','Ethiopia Sidamo Natural','近所の焙煎所','Neighborhood roaster','bean','light','mcoarse',16,90,[['00:30',50],['01:20',200]],4.5,[2,4,3,5,5],'ベリーの甘さ。氷で急冷してもよさそう。','Sweet berry notes. Would work iced.','Heirloom','',1650,false],
    [cur(5),'07:40','VN','ベトナム フィンブレンド','Vietnam Phin Blend','ハノイのカフェ','Café in Hanoi','ground','dark','fine',20,96,[['04:30',100]],4,[5,1,5,3,4],'練乳を入れて濃厚に。朝にちょうどいい。','Rich with condensed milk. Great in the morning.','Robusta','',900,false],
    [cur(3),'10:05','CO','コロンビア ウィラ','Colombia Huila','駅前のカフェ','Station café','cafe','medium','medium',14,91,[['00:40',40],['01:30',170]],4,[3,3,4,4,4],'キャラメルの甘さ。バランスがいい。','Caramel sweetness and good balance.','Caturra','La Esperanza',650,false],
    [cur(2),'20:20','BR','ブラジル サントス No.2','Brazil Santos No.2','スーパー','Supermarket','ground','medium','medium',15,90,[['03:00',240]],3.5,[3,2,4,3,3],'安定の味。ミルクにも合う。','Reliable flavor. Pairs well with milk.','Bourbon','',780,false],
    [ago(1,24),'09:00','PA','パナマ ゲイシャ','Panama Geisha','専門店','Specialty shop','bean','light','medium',15,93,[['00:40',45],['01:00',110],['00:50',85]],5,[1,5,3,5,5],'特別な日の一杯。紅茶のような余韻。','A special-occasion cup with a tea-like finish.','Geisha','Boquete',3200,true],
    [ago(1,12),'15:10','KE','ケニア ニエリ AA','Kenya Nyeri AA','専門店','Specialty shop','bean','medium','medium',15,92,[['00:35',40],['01:50',200]],4.5,[3,5,4,4,3],'カシスのような酸味。','Blackcurrant acidity.','SL28','',1900,false],
    [ago(2,20),'11:30','ID','インドネシア マンデリン','Indonesia Mandheling','近所の焙煎所','Neighborhood roaster','bean','dark','mcoarse',17,88,[['00:30',40],['02:30',220]],3.5,[5,1,5,3,2],'どっしり。少し重すぎたので次は湯温を下げる。','Heavy. Try lower water temperature next time.','Mandheling','',1400,false],
    [ago(2,8),'08:30','GT','グアテマラ アンティグア','Guatemala Antigua','駅前のカフェ','Station café','cafe','medium','medium',15,91,[['03:10',240]],4,[3,3,4,4,3],'カカオとスパイス。','Cocoa and spice.','Bourbon','',600,false],
    [ago(3,15),'13:00','HI','ハワイ コナ','Hawaii Kona','旅行先のお店','Shop on a trip','bean','medium','medium',15,91,[['00:30',40],['02:00',200]],4.5,[2,3,3,5,4],'なめらかで、やさしい香り。','Smooth with a gentle aroma.','Typica','Holualoa',4500,false],
    [ago(5,10),'09:45','CR','コスタリカ タラス ハニー','Costa Rica Tarrazú Honey','専門店','Specialty shop','bean','light','medium',15,92,[['00:35',40],['02:05',210]],4,[2,4,3,4,5],'蜂蜜のような甘さ。','Honey-like sweetness.','Catuai','',1500,false],
    [ago(14,18),'10:10','JM','ジャマイカ ブルーマウンテン','Jamaica Blue Mountain','贈り物','Gift','ground','medium','medium',15,90,[['03:20',240]],4.5,[2,3,4,4,4],'バランスがとてもいい。','Very balanced.','Typica','',5000,false],
  ];
  const tasteKeys = ['bitter', 'acid', 'body', 'aroma', 'sweet'];
  _samples = rows.map((row, i) => {
    const [date, time, country, nj, ne, sj, se, form, roast, grind, dose, temp, sets, rating, taste, mj, me, variety, farm, price, fav] = row;
    const r = blankRecord();
    return {
      ...r, id:'sample-' + i, _sample:true, date, time, country,
      name: ja ? nj : ne, shop: ja ? sj : se, form, roast, grind,
      dose: String(dose), temp: String(temp),
      sets: sets.map(([t, ml]) => ({t, ml:String(ml)})),
      rating, taste: Object.fromEntries(tasteKeys.map((k, n) => [k, taste[n]])),
      memo: ja ? mj : me, variety, farm, price: String(price), fav,
    };
  });
  _samplesKey = key;
  return _samples;
}
