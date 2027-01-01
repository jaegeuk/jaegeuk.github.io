// Oh Bar menu. To add a drink, copy one block below; the guest menu and
// the bartender recipes both read this file.
//   cat   : 'cocktail' | 'mocktail' | 'leaf' | 'tea' | 'boba'
//   img   : 3:4 picture in bar/img/ (optional)    card: photo of the recipe card (optional)
//   points: short tasting notes shown in the guest menu and the recipe
//   story : background to tell guests, shown to the bartender only
//   steps : { en, ko, items: [[en, ko, amount for one glass, unit]] }
//           units: ml, oz (syrups and purees; 4 / 3 shows as 1⅓), g, scoop, shot, cube, dash, tsp, tbsp, pinch, piece, leaf, count, top (= fill the glass)
window.OHBAR = {
  cats: [
    { id: 'cocktail', en: 'Cocktails', ko: '칵테일' },
    { id: 'mocktail', en: 'Mocktails', ko: '무알콜 칵테일' },
    { id: 'leaf', en: 'Hot drinks', ko: '따뜻한 음료' },
    { id: 'tea', en: 'Iced tea & latte', ko: '아이스티 · 라떼' },
    { id: 'boba', en: 'Boba & milk tea', ko: '보바 · 밀크티' }
  ],
  drinks: [
    {
      id: 'old-fashioned', cat: 'cocktail', en: 'Bourbon Old Fashioned', ko: '버번 올드 패션드',
      desc: { en: 'Bourbon stirred with maple syrup and bitters over one large ice cube, with orange peel.', ko: '버번에 메이플 시럽과 비터스를 넣고 큰 얼음 위에서 저어 오렌지 향을 입힌 칵테일.' },
      points: { en: ['Bourbon vanilla and caramel with maple sweetness', 'Strong, one to sip slowly', 'Softens as the ice melts'],
        ko: ['버번의 바닐라 향에 메이플의 달콤함', '도수가 높아 천천히 마시는 한 잔', '얼음이 녹을수록 부드러워져요'] },
      story: {
        en: [
          'In 1806 an American newspaper described a "cocktail" as spirits, sugar, water and bitters. That is exactly this drink.',
          'As cocktails got fancier in the late 1800s, people asked for one made the "old-fashioned" way, and the name stuck.',
          'Bourbon is at least 51% corn and ages in new charred oak, which gives the vanilla and caramel.',
          'The classic uses sugar. Ours uses maple syrup, which blends in without muddling and suits the oak.'
        ],
        ko: [
          '1806년 미국 신문이 "칵테일"을 술, 설탕, 물, 비터스를 섞은 음료라고 풀이했는데, 올드 패션드가 바로 그 구성이에요.',
          '19세기 후반 칵테일이 화려해지자 손님들이 "옛날 방식(old-fashioned)으로" 달라고 하던 말이 이름이 됐다고 해요.',
          '버번은 옥수수를 51% 이상 쓰고 속을 태운 새 오크통에서 숙성해요. 바닐라와 캐러멜 향이 여기서 나와요.',
          '원래는 설탕을 쓰지만 우리 집은 메이플 시럽을 써요. 으깨지 않아도 잘 섞이고, 버번의 오크 향과 잘 어울려요.'
        ]
      },
      has: ['alcohol'],
      img: 'old-fashioned.svg',
      steps: [
        { en: 'Put the maple syrup and bitters in a rocks glass.', ko: '온더록스 잔에 메이플 시럽과 비터스를 넣는다.', items: [['Maple syrup', '메이플 시럽', 1 / 4, 'oz'], ['Bitters', '비터스', 2, 'dash']] },
        { en: 'Add the bourbon and stir until the syrup blends in.', ko: '버번을 붓고 시럽이 풀릴 때까지 젓는다.', items: [['Bourbon', '버번 위스키', 60, 'ml']] },
        { en: 'Add one large ice cube and stir for 20 to 30 seconds, until well chilled.', ko: '큰 얼음 하나를 넣고 충분히 차가워지도록 20~30초 젓는다.' },
        { en: 'Twist the orange peel over the glass, rub it around the rim and drop it in.', ko: '오렌지 껍질을 잔 위에서 비틀어 향을 내고, 잔 입구에 문지른 뒤 넣는다.', items: [['Orange peel', '오렌지 껍질', 1, 'piece']] }
      ]
    },
    {
      id: 'mojito', cat: 'cocktail', en: 'Mojito', ko: '모히또',
      desc: { en: 'White rum with fresh mint, lime and soda.', ko: '화이트 럼에 민트와 라임, 탄산수를 더한 시원한 칵테일.' },
      points: { en: ['Fresh and tart with mint and lime', 'Light and fizzy', 'Sweetness can be adjusted'],
        ko: ['민트와 라임으로 상쾌하고 새콤해요', '탄산이 있어 가볍게 넘어가요', '단맛은 설탕으로 조절할 수 있어요'] },
      story: {
        en: [
          'It comes from Havana, Cuba.',
          'A drink called El Draque, after the privateer Francis Drake, is said to be its ancestor, though that is closer to legend.',
          'Hemingway is famously linked to it, but the evidence is thin.',
          'Crushing mint hard makes it bitter, so it is only pressed.'
        ],
        ko: [
          '쿠바 아바나에서 태어난 칵테일이에요.',
          '16세기 해적 드레이크의 이름을 딴 "엘 드라케"라는 술이 조상이라는 이야기가 있지만, 전설에 가까워요.',
          '헤밍웨이가 즐겼다는 말이 유명한데 확실한 근거는 약해요.',
          '민트를 세게 으깨면 쓴맛이 나와서, 누르기만 해요.'
        ]
      },
      has: ['alcohol'],
      img: 'mojito.svg',
      steps: [
        { en: 'Press gently in a tall glass, just until the mint smells. Do not shred the leaves.', ko: '긴 잔에 넣고 민트 향이 올라올 만큼만 살살 누른다. 잎이 찢어지지 않게 한다.', items: [['Mint leaves', '민트 잎', 10, 'leaf'], ['Sugar', '설탕', 2, 'tsp'], ['Lime juice', '라임즙', 20, 'ml']] },
        { en: 'Add the rum and stir until the sugar dissolves.', ko: '럼을 붓고 설탕이 녹을 때까지 젓는다.', items: [['White rum', '화이트 럼', 45, 'ml']] },
        { en: 'Fill the glass with ice.', ko: '잔에 얼음을 가득 채운다.' },
        { en: 'Top with soda and stir lightly from the bottom.', ko: '탄산수로 잔을 채우고 바닥부터 가볍게 젓는다.', items: [['Soda water', '탄산수', 1, 'top']] },
        { en: 'Garnish with a mint sprig and a lime slice.', ko: '민트 줄기와 라임 슬라이스로 장식한다.', items: [['Mint sprig', '민트 줄기', 1, 'piece'], ['Lime slice', '라임 슬라이스', 1, 'piece']] }
      ]
    },
    {
      id: 'ocean-breeze', cat: 'cocktail', en: 'Ocean Breeze', ko: '오션 브리즈',
      desc: { en: 'Blue curaçao and white rum with lemonade.', ko: '블루 큐라소와 화이트 럼에 레모네이드를 섞은 바다색 칵테일.' },
      points: { en: ['Sweet and tart, with orange and lemon', 'Bright ocean blue, good for photos', 'The sweetness hides the alcohol, so take it slow'],
        ko: ['오렌지 향과 레몬의 새콤달콤한 맛', '바다처럼 파란색이라 사진이 잘 나와요', '달콤해서 술맛이 덜 느껴지니 천천히'] },
      story: {
        en: [
          'Blue curaçao is named after the Caribbean island of Curaçao and flavored with the peel of a bitter orange called laraha.',
          'The blue is only coloring. The flavor is orange.',
          'There is no single original recipe: bars use rum, vodka or coconut rum.',
          'The similar-sounding Sea Breeze is a different drink, with vodka, cranberry and grapefruit.'
        ],
        ko: [
          '블루 큐라소는 카리브해의 퀴라소섬에서 온 이름으로, 라라하라는 쓴 오렌지 껍질로 향을 낸 술이에요.',
          '파란색은 맛과 상관없는 색소예요. 맛은 오렌지예요.',
          '정해진 원조 레시피가 없어서 바마다 럼, 보드카, 코코넛 럼을 써요.',
          '이름이 비슷한 "시 브리즈"는 보드카, 크랜베리, 자몽으로 만드는 다른 칵테일이에요.'
        ]
      },
      has: ['alcohol'],
      img: 'ocean-breeze.svg',
      steps: [
        { en: 'Put ice in the shaker and add everything.', ko: '셰이커에 얼음을 넣고 재료를 모두 붓는다.', items: [['Blue curaçao', '블루 큐라소', 30, 'ml'], ['White rum', '화이트 럼', 30, 'ml'], ['Lemonade', '레모네이드', 120, 'ml']] },
        { en: 'Shake until well chilled. If the lemonade is fizzy, stir in the glass instead.', ko: '충분히 차가워지도록 흔든다. 탄산 레모네이드라면 흔들지 말고 잔에서 젓는다.' },
        { en: 'Strain into a tall glass filled with ice.', ko: '얼음을 채운 긴 잔에 걸러 따른다.' },
        { en: 'Garnish with a lemon slice and blueberries.', ko: '레몬 슬라이스와 블루베리로 장식한다.', items: [['Lemon slice', '레몬 슬라이스', 1, 'piece'], ['Blueberries', '블루베리', 3, 'count']] }
      ]
    },
    {
      id: 'shirley-temple', cat: 'mocktail', en: 'Shirley Temple', ko: '셜리 템플',
      desc: { en: 'Ginger ale with grenadine, lime and a cherry. No alcohol.', ko: '진저에일에 그레나딘과 라임, 체리를 더한 음료. 술이 들어가지 않아요.' },
      points: { en: ['Ginger with sweet pomegranate syrup', 'No alcohol or caffeine, good for kids', 'Pink and fizzy'],
        ko: ['생강 향에 석류 시럽의 달콤함', '술과 카페인이 없어 아이들도 좋아요', '탄산이 톡톡, 분홍빛 음료'] },
      story: {
        en: [
          'Named after Shirley Temple, the 1930s child star, so that a child could have a drink among adults.',
          'Several restaurants claim to have invented it, so the origin is unclear.',
          'She reportedly found it too sweet herself.',
          'Grenadine is originally pomegranate syrup. Add vodka and it becomes a Dirty Shirley.'
        ],
        ko: [
          '1930년대 할리우드 아역 스타 셜리 템플의 이름을 땄어요. 어른들 사이에서 아이도 마실 수 있게 만든 음료라고 해요.',
          '원조라고 말하는 식당이 여럿이라 정확한 시작은 분명하지 않아요.',
          '정작 본인은 너무 달아서 좋아하지 않았다고 해요.',
          '그레나딘은 원래 석류 시럽이에요. 보드카를 넣으면 "더티 셜리"가 돼요.'
        ]
      },
      has: ['nonalcoholic'],
      img: 'shirley-temple.svg',
      steps: [
        { en: 'Fill a tall glass with ice.', ko: '긴 잔에 얼음을 가득 채운다.' },
        { en: 'Pour in the grenadine and lime juice.', ko: '그레나딘 시럽과 라임즙을 붓는다.', items: [['Grenadine', '그레나딘 시럽', 1, 'oz'], ['Lime juice', '라임즙', 15, 'ml']] },
        { en: 'Slowly add the ginger ale and stir lightly.', ko: '진저에일을 천천히 붓고 가볍게 젓는다.', items: [['Ginger ale', '진저에일', 200, 'ml']] },
        { en: 'Garnish with a maraschino cherry.', ko: '마라스키노 체리를 올린다.', items: [['Maraschino cherry', '마라스키노 체리', 1, 'count']] }
      ]
    },
    {
      id: 'green-tea', cat: 'leaf', en: 'Green Tea', ko: '녹차',
      desc: { en: 'Fresh and grassy, brewed cooler so it stays sweet.', ko: '풋풋하고 산뜻한 차. 낮은 온도로 우려 떫지 않게.' },
      points: { en: ['Clean, grassy taste', 'Refreshing after a meal', 'Turns bitter if steeped too long'],
        ko: ['풀 향이 나는 산뜻한 맛', '식사 뒤 입가심으로 좋아요', '오래 우리면 떫어져요'] },
      story: {
        en: [
          'Green, white, oolong, black and dark tea all come from the same plant. The processing differs.',
          'Green tea is heated soon after picking, which stops oxidation and keeps it green.',
          'Korea and China mostly pan-fire it, Japan mostly steams it, so Korean tea is nuttier and Japanese tea grassier.',
          'Korean green tea is graded by harvest: ujeon, sejak, jungjak. Earlier means smaller leaves and a softer taste.'
        ],
        ko: [
          '녹차, 백차, 우롱차, 홍차, 흑차는 모두 같은 차나무 잎이에요. 만드는 방법이 달라요.',
          '녹차는 딴 잎을 바로 가열해 산화를 막아서 초록색이 남아요.',
          '한국과 중국은 주로 솥에 덖고, 일본은 주로 쪄요. 그래서 한국 차는 구수하고 일본 차는 풀 향이 진해요.',
          '한국 녹차는 따는 시기에 따라 우전, 세작, 중작으로 불러요. 이를수록 잎이 작고 맛이 부드러워요.'
        ]
      },
      has: ['caffeine'],
      img: 'green-tea.svg',
      steps: [
        { en: 'Warm the pot and cup with hot water, then empty them.', ko: '뜨거운 물로 찻주전자와 잔을 데운 뒤 비운다.' },
        { en: 'Put the tea in the pot.', ko: '찻잎을 넣는다.', items: [['Green Tea leaves', '녹차 잎', 2, 'g']] },
        { en: 'Bring the water to about 80°C (176°F).', ko: '물을 80°C 정도로 맞춘다.', items: [['Water', '물', 200, 'ml']] },
        { en: 'Pour and steep for 2 minutes.', ko: '물을 붓고 2분 우린다.' },
        { en: 'Strain into the cup. The same leaves can be steeped again.', ko: '걸러서 잔에 따른다. 같은 잎으로 더 우려도 된다.' }
      ]
    },
    {
      id: 'white-tea', cat: 'leaf', en: 'White Tea', ko: '백차',
      desc: { en: 'Light and softly sweet, the least processed tea.', ko: '가공을 가장 적게 한, 은은하고 달큰한 차.' },
      points: { en: ['The most delicate of the five teas', 'Faint floral, honey-like sweetness', 'One to enjoy slowly'],
        ko: ['다섯 가지 차 중 가장 은은해요', '꽃과 꿀 같은 옅은 단맛', '향을 천천히 즐기는 차'] },
      story: {
        en: [
          'It is simply withered and dried, without pan-firing or rolling.',
          'The name comes from the white down on the young buds.',
          'Its home is Fujian, China. Silver Needle, made only from buds, is the best known.',
          'With age it takes on honey and dried-fruit notes, so some people look for old white tea.'
        ],
        ko: [
          '덖거나 비비지 않고 시들려서 말리기만 해요.',
          '어린 싹에 난 하얀 솜털 때문에 백차라고 불러요.',
          '중국 푸젠성이 본고장이고, 싹으로만 만든 "백호은침"이 대표예요.',
          '묵히면 꿀과 말린 과일 향이 나서 오래된 백차를 찾는 사람도 많아요.'
        ]
      },
      has: ['caffeine'],
      img: 'white-tea.svg',
      steps: [
        { en: 'Warm the pot and cup with hot water, then empty them.', ko: '뜨거운 물로 찻주전자와 잔을 데운 뒤 비운다.' },
        { en: 'Put the tea in the pot.', ko: '찻잎을 넣는다.', items: [['White Tea leaves', '백차 잎', 3, 'g']] },
        { en: 'Bring the water to about 85°C (185°F).', ko: '물을 85°C 정도로 맞춘다.', items: [['Water', '물', 200, 'ml']] },
        { en: 'Pour and steep for 4 minutes.', ko: '물을 붓고 4분 우린다.' },
        { en: 'Strain into the cup. The same leaves can be steeped again.', ko: '걸러서 잔에 따른다. 같은 잎으로 더 우려도 된다.' }
      ]
    },
    {
      id: 'oolong-tea', cat: 'leaf', en: 'Oolong Tea', ko: '우롱차',
      desc: { en: 'Partly oxidized, floral with a roasted finish.', ko: '녹차와 홍차 사이. 꽃향기에 구수한 끝맛.' },
      points: { en: ['Floral and toasty at once', 'Goes well with rich food', 'The aroma changes with each steeping'],
        ko: ['꽃향기와 구수함을 함께', '기름진 음식과 잘 어울려요', '여러 번 우리면 향이 달라져요'] },
      story: {
        en: [
          'Oolong means "black dragon".',
          'It sits between green and black tea: lightly oxidized is floral, heavily oxidized is fruity and roasted.',
          'Tieguanyin from China and Dong Ding from Taiwan are famous ones.',
          'The rolled leaves open up as they steep, which is fun to show guests.'
        ],
        ko: [
          '우롱(烏龍)은 "검은 용"이라는 뜻이에요.',
          '녹차와 홍차의 중간으로, 조금만 산화시키면 꽃향기, 많이 산화시키면 과일과 구운 향이 나요.',
          '중국의 철관음, 대만의 동정우롱이 유명해요.',
          '동글동글하게 말린 잎이 우릴수록 펴지는 걸 보여 주면 손님들이 좋아해요.'
        ]
      },
      has: ['caffeine'],
      img: 'oolong-tea.svg',
      steps: [
        { en: 'Warm the pot and cup with hot water, then empty them.', ko: '뜨거운 물로 찻주전자와 잔을 데운 뒤 비운다.' },
        { en: 'Put the tea in the pot.', ko: '찻잎을 넣는다.', items: [['Oolong Tea leaves', '우롱차 잎', 3, 'g']] },
        { en: 'Bring the water to about 95°C (203°F).', ko: '물을 95°C 정도로 맞춘다.', items: [['Water', '물', 200, 'ml']] },
        { en: 'Pour and steep for 3 minutes.', ko: '물을 붓고 3분 우린다.' },
        { en: 'Strain into the cup. The same leaves can be steeped again.', ko: '걸러서 잔에 따른다. 같은 잎으로 더 우려도 된다.' }
      ]
    },
    {
      id: 'black-tea', cat: 'leaf', en: 'Black Tea', ko: '홍차',
      desc: { en: 'Fully oxidized, full-bodied and malty.', ko: '완전히 산화시킨 진하고 향이 깊은 차.' },
      points: { en: ['Bold and full-bodied', 'Takes milk, lemon or sugar well', 'Good with cookies and cake'],
        ko: ['다섯 가지 차 중 맛이 또렷하고 진한 편', '우유나 레몬, 설탕과 잘 어울려요', '쿠키·케이크와 함께하기 좋아요'] },
      story: {
        en: [
          'The West named it for the dark leaf. East Asia calls it "red tea", for the color in the cup.',
          'Full oxidation makes it bold and helps it keep well.',
          'Assam is strong and good with milk. Darjeeling is fragrant and good on its own.',
          'Earl Grey is black tea scented with bergamot, a citrus fruit.'
        ],
        ko: [
          '서양은 잎 색을 보고 블랙티, 동아시아는 우린 물 색을 보고 홍차(붉은 차)라고 불러요.',
          '잎을 완전히 산화시켜서 맛이 진하고 오래 보관할 수 있어요.',
          '아삼은 진해서 밀크티에, 다르질링은 향이 좋아 그냥 마시기에 좋아요.',
          '얼그레이는 홍차에 베르가못이라는 감귤 향을 입힌 차예요.'
        ]
      },
      has: ['caffeine'],
      img: 'black-tea.svg',
      steps: [
        { en: 'Warm the pot and cup with hot water, then empty them.', ko: '뜨거운 물로 찻주전자와 잔을 데운 뒤 비운다.' },
        { en: 'Put the tea in the pot.', ko: '찻잎을 넣는다.', items: [['Black Tea leaves', '홍차 잎', 3, 'g']] },
        { en: 'Bring the water to about 95°C (203°F).', ko: '물을 95°C 정도로 맞춘다.', items: [['Water', '물', 200, 'ml']] },
        { en: 'Pour and steep for 3 minutes.', ko: '물을 붓고 3분 우린다.' },
        { en: 'Strain into the cup. The same leaves can be steeped again.', ko: '걸러서 잔에 따른다. 같은 잎으로 더 우려도 된다.' }
      ]
    },
    {
      id: 'dark-tea', cat: 'leaf', en: 'Dark Tea (Pu-erh)', ko: '흑차 (보이차)',
      desc: { en: 'Fermented and aged, earthy and smooth.', ko: '발효시켜 묵힌 차. 흙내음이 나고 부드러운 맛.' },
      points: { en: ['Deep, woody and earthy', 'Smooth, with little bitterness', 'Suits the end of a heavy meal'],
        ko: ['나무와 흙 같은 깊은 향', '떫은맛이 적고 부드러워요', '묵직한 식사 뒤에 어울려요'] },
      story: {
        en: [
          'Other teas are oxidized, not fermented. Dark tea really is fermented, by microbes.',
          'Pu-erh comes from Yunnan, China.',
          'Raw pu-erh ages slowly. Ripe pu-erh uses a faster method from the 1970s and is darker and smoother.',
          'It is often pressed into round cakes for transport, traditionally 357 g each.'
        ],
        ko: [
          '다른 차의 "발효"는 사실 산화인데, 흑차는 미생물로 진짜 발효시킨 차예요.',
          '보이차는 중국 윈난성에서 나와요.',
          '천천히 묵히는 생차와, 1970년대에 나온 빠른 발효법으로 만든 숙차가 있어요. 숙차가 더 검고 부드러워요.',
          '옮기기 쉽게 둥글게 눌러 굳힌 "병차"가 흔하고, 전통적인 무게는 357 g이에요.'
        ]
      },
      has: ['caffeine'],
      img: 'dark-tea.svg',
      steps: [
        { en: 'Warm the pot and cup with hot water, then empty them.', ko: '뜨거운 물로 찻주전자와 잔을 데운 뒤 비운다.' },
        { en: 'Put the tea in the pot.', ko: '찻잎을 넣는다.', items: [['Dark Tea (Pu-erh) leaves', '흑차 (보이차) 잎', 3, 'g']] },
        { en: 'Rinse the leaves with a splash of boiling water and pour it off.', ko: '끓는 물을 조금 부어 찻잎을 한 번 헹구고 물은 버린다.' },
        { en: 'Use water at a full boil (100°C / 212°F).', ko: '팔팔 끓인 물(100°C)을 쓴다.', items: [['Water', '물', 200, 'ml']] },
        { en: 'Pour and steep for 3 minutes.', ko: '물을 붓고 3분 우린다.' },
        { en: 'Strain into the cup. The same leaves can be steeped again.', ko: '걸러서 잔에 따른다. 같은 잎으로 더 우려도 된다.' }
      ]
    },
    {
      id: 'hot-cocoa', cat: 'leaf', en: 'Hot Cocoa', ko: '핫코코아',
      desc: { en: 'Cocoa and melted dark chocolate in hot milk, with marshmallows.', ko: '따뜻한 우유에 코코아와 다크 초콜릿을 녹이고 마시멜로를 올린 음료.' },
      points: { en: ['Rich, chocolatey and creamy', 'Only a little caffeine, good for kids too', 'Sweetness can be adjusted'],
        ko: ['진한 초콜릿에 우유의 부드러움', '카페인이 적어 아이들도 좋아요', '단맛은 설탕으로 조절할 수 있어요'] },
      story: {
        en: [
          'The Maya and Aztecs drank cacao long ago, but bitter and often spiced with chili.',
          'Spain brought it to Europe in the 1500s, where sugar was added and it became the sweet drink we know.',
          'In 1828 a Dutch press that squeezed the fat out of cacao made cocoa powder possible.',
          'Strictly, cocoa is made from powder and hot chocolate from melted chocolate. Ours uses both.',
          'A pinch of salt does not make it salty. It brings out the chocolate.'
        ],
        ko: [
          '마야와 아즈텍 사람들은 오래전부터 카카오를 마셨는데, 달지 않고 쓴 음료에 고추를 넣기도 했어요.',
          '1500년대에 스페인을 거쳐 유럽에 전해졌고, 설탕을 넣으면서 지금처럼 달콤해졌어요.',
          '1828년 네덜란드에서 카카오의 지방을 짜내는 압착기가 나오면서 코코아 가루를 만들 수 있게 됐어요.',
          '엄밀히는 가루로 만들면 코코아, 초콜릿을 녹이면 핫초콜릿이에요. 우리 집은 둘 다 넣어요.',
          '소금을 아주 조금 넣으면 짜지 않고 초콜릿 맛이 더 진해져요.'
        ]
      },
      has: ['dairy', 'caffeine'],
      img: 'hot-cocoa.svg',
      steps: [
        { en: 'Mix the cocoa, sugar and salt in a small pan with a splash of the milk until smooth.', ko: '작은 냄비에 코코아 가루, 설탕, 소금을 넣고 우유를 조금만 부어 덩어리 없이 갠다.', items: [['Cocoa powder', '코코아 가루', 1, 'tbsp'], ['Sugar', '설탕', 1, 'tbsp'], ['Salt', '소금', 1, 'pinch']] },
        { en: 'Add the rest of the milk and warm over medium-low heat, stirring. Do not let it boil.', ko: '남은 우유를 붓고 중약불에서 저으며 데운다. 끓이지 않는다.', items: [['Milk of your choice', '우유(원하는 종류)', 240, 'ml']] },
        { en: 'Take it off the heat and whisk in the chocolate until it melts.', ko: '불을 끄고 다크 초콜릿을 넣어 다 녹을 때까지 거품기로 젓는다.', items: [['Dark chocolate', '다크 초콜릿', 20, 'g']] },
        { en: 'Pour into a mug and top with marshmallows.', ko: '머그잔에 따르고 마시멜로를 올린다.', items: [['Marshmallows', '마시멜로', 3, 'count']] }
      ]
    },
    {
      id: 'golden-spring', cat: 'tea', en: 'Golden Spring', ko: '골든 스프링',
      desc: { en: 'Osmanthus oolong shaken with pineapple puree.', ko: '계화 우롱차에 파인애플 퓌레를 넣고 흔든 아이스티.' },
      points: { en: ['Sweet-tart pineapple with a floral note', 'A fruit-forward iced tea', 'No dairy'],
        ko: ['파인애플의 새콤달콤함에 꽃향기', '과일 맛이 진한 아이스티', '우유가 들어가지 않아요'] },
      story: {
        en: [
          'Osmanthus is a tiny autumn flower with a strong scent like apricot or peach.',
          'In China and Taiwan it scents tea, sweets and wine.',
          'Taiwan pairs pineapple cakes with oolong tea, and this drink is the same match.'
        ],
        ko: [
          '계화는 가을에 피는 목서꽃이에요. 작은 꽃인데 살구나 복숭아 같은 달콤한 향이 멀리 퍼져요.',
          '중국과 대만에서는 계화로 차, 떡, 술에 향을 입혀요.',
          '대만에서는 파인애플 과자(펑리수)에 우롱차를 곁들이는데, 이 음료도 같은 조합이에요.'
        ]
      },
      has: ['caffeine'],
      img: 'golden-spring.jpg', card: 'golden-spring-card.jpg',
      steps: [
        { en: 'Fill the shaker with tea.', ko: '셰이커에 차를 붓는다.', items: [['Osmanthus oolong tea', '계화 우롱차', 400, 'ml']] },
        { en: 'Measure with a jigger and add to the shaker.', ko: '지거로 계량해 셰이커에 넣는다.', items: [['Sugar syrup', '설탕 시럽', 4 / 3, 'oz']] },
        { en: 'Add the pineapple puree.', ko: '파인애플 퓌레를 넣는다.', items: [['Pineapple puree', '파인애플 퓌레', 3, 'scoop']] },
        { en: 'Add some ice. Put on the top half of the shaker, then the small lid.', ko: '얼음을 넣고, 셰이커 윗부분을 덮은 다음 작은 뚜껑을 닫는다.' },
        { en: 'Shake carefully while holding the lid.', ko: '뚜껑을 잡고 조심해서 흔든다.' },
        { en: 'Pour into a serving cup.', ko: '서빙 컵에 옮겨 담는다.' }
      ]
    },
    {
      id: 'berry-merry', cat: 'tea', en: 'Berry Merry', ko: '베리 메리',
      desc: { en: 'Jasmine green tea with strawberry puree and orange juice.', ko: '재스민 녹차에 딸기 퓌레와 오렌지 주스.' },
      points: { en: ['Bright strawberry and orange', 'A clean jasmine finish', 'No dairy'],
        ko: ['딸기와 오렌지의 상큼함', '재스민 꽃향기로 깔끔한 끝맛', '우유가 들어가지 않아요'] },
      story: {
        en: [
          'Traditionally jasmine tea is scented with real flowers, not flavoring.',
          'Jasmine opens at night, so tea and blossoms are layered in the evening and the flowers sifted out later. Good teas repeat this several times.',
          'The slight bitterness of green tea balances the strawberry and orange.'
        ],
        ko: [
          '재스민차는 향료가 아니라 진짜 꽃으로 향을 입히는 게 전통 방식이에요.',
          '재스민은 밤에 피어서, 저녁에 꽃과 찻잎을 섞어 두고 향이 배면 꽃을 골라내요. 좋은 차는 이걸 여러 번 반복해요.',
          '녹차의 쌉쌀함이 딸기와 오렌지의 단맛을 잡아 줘요.'
        ]
      },
      has: ['caffeine'],
      img: 'berry-merry.jpg', card: 'berry-merry-card.jpg',
      steps: [
        { en: 'Fill the shaker with tea.', ko: '셰이커에 차를 붓는다.', items: [['Jasmine green tea', '재스민 녹차', 400, 'ml']] },
        { en: 'Measure with a jigger and add to the shaker.', ko: '지거로 계량해 셰이커에 넣는다.', items: [['Sugar syrup', '설탕 시럽', 4 / 3, 'oz'], ['Strawberry puree', '딸기 퓌레', 4 / 3, 'oz'], ['Orange juice', '오렌지 주스', 40, 'ml']] },
        { en: 'Add some ice. Put on the top half of the shaker, then the small lid.', ko: '얼음을 넣고, 셰이커 윗부분을 덮은 다음 작은 뚜껑을 닫는다.' },
        { en: 'Shake carefully while holding the lid.', ko: '뚜껑을 잡고 조심해서 흔든다.' },
        { en: 'Pour into a serving cup.', ko: '서빙 컵에 옮겨 담는다.' }
      ]
    },
    {
      id: 'matcha-cream-latte', cat: 'tea', en: 'Matcha Cream Latte', ko: '말차 크림 라떼',
      desc: { en: 'Iced milk and espresso under a layer of matcha cream.', ko: '차가운 우유와 에스프레소 위에 말차 크림을 올린 라떼.' },
      points: { en: ['Three layers: matcha, coffee and milk', 'Bittersweet, with a creamy top', 'Both matcha and coffee, so more caffeine'],
        ko: ['말차, 커피, 우유가 세 층으로', '쌉쌀함과 크림의 달콤함이 같이 와요', '말차와 커피가 다 들어가 카페인이 많은 편'] },
      story: {
        en: [
          'Matcha is finely ground tea grown in shade before picking, which gives the deep color and umami.',
          'With green tea you drink the infusion. With matcha you drink the whole leaf.',
          'Cafes also call matcha with espresso a "dirty matcha".',
          'Suggest a first sip through the cream before stirring.'
        ],
        ko: [
          '말차는 따기 전에 햇빛을 가려 키운 찻잎을 곱게 간 가루예요. 그늘 덕분에 색이 진하고 감칠맛이 나요.',
          '녹차는 우려서 물만 마시지만 말차는 잎을 통째로 마셔요.',
          '말차에 에스프레소를 넣은 음료를 카페에서는 "더티 말차"라고도 불러요.',
          '섞지 말고 먼저 크림부터 한 모금 마셔 보라고 권해 보세요.'
        ]
      },
      has: ['caffeine', 'dairy'],
      img: 'matcha-cream-latte.jpg', card: 'matcha-cream-latte-card.jpg',
      steps: [
        { en: 'Measure the milk into the shaker.', ko: '셰이커에 우유를 붓는다.', items: [['Milk of your choice', '우유(원하는 종류)', 200, 'ml']] },
        { en: 'Fill a serving cup halfway with ice.', ko: '서빙 컵에 얼음을 반 컵 채운다.' },
        { en: 'Pull one shot on the espresso machine.', ko: '에스프레소 머신으로 1샷을 내린다.', items: [['Espresso', '에스프레소', 1, 'shot']] },
        { en: 'Blend for 10 seconds to make the matcha cream.', ko: '블렌더에 넣고 10초 갈아 말차 크림을 만든다.', items: [['Heavy cream', '생크림', 50, 'ml'], ['Milk (for the cream)', '우유(크림용)', 50, 'ml'], ['Matcha powder', '말차 가루', 1, 'scoop'], ['Sugar', '설탕', 2, 'scoop']] },
        { en: 'Pour the milk over the ice, layer the coffee on top, then the matcha cream.', ko: '얼음 컵에 우유를 붓고, 그 위에 커피, 마지막에 말차 크림을 층층이 올린다.' }
      ]
    },
    {
      id: 'osmanthus-oolong-milk-tea', cat: 'boba', en: 'Osmanthus Oolong Milk Tea', ko: '계화 우롱 밀크티',
      desc: { en: 'Fragrant osmanthus oolong with half-and-half or your milk.', ko: '향긋한 계화 우롱차에 하프앤하프나 원하는 우유를 넣은 밀크티.' },
      points: { en: ['Osmanthus smells sweet, a little like apricot', 'Lighter and more fragrant than black milk tea', 'Can be made with oat or almond milk'],
        ko: ['계화꽃의 달콤한 살구 같은 향', '홍차 밀크티보다 가볍고 향긋해요', '귀리·아몬드 우유로 바꿀 수 있어요'] },
      story: {
        en: [
          'Bubble tea began in Taiwan in the 1980s. Chun Shui Tang in Taichung and Hanlin in Tainan both claim it.',
          'Boba are tapioca pearls, made from the starch of the cassava root.',
          'The Chinese city of Guilin is named for its osmanthus trees.',
          'Half-and-half is equal parts milk and cream, so 40 ml is already rich.'
        ],
        ko: [
          '버블티는 1980년대 대만에서 시작됐어요. 타이중의 춘수이탕과 타이난의 한린이 서로 원조라고 해요.',
          '보바는 타피오카 펄이고, 카사바라는 뿌리의 전분으로 만들어요.',
          '중국 도시 구이린(桂林)은 "계화나무 숲"이라는 뜻이에요.',
          '하프앤하프는 우유와 크림을 반씩 섞은 것이라 40 ml만 넣어도 진해요.'
        ]
      },
      has: ['caffeine', 'dairy'],
      img: 'osmanthus-oolong-milk-tea.jpg', card: 'osmanthus-oolong-milk-tea-card.jpg',
      steps: [
        { en: 'Fill the shaker with tea.', ko: '셰이커에 차를 붓는다.', items: [['Osmanthus oolong tea', '계화 우롱차', 350, 'ml']] },
        { en: 'Measure with a jigger and add to the shaker. Use half-and-half or milk, not both.', ko: '지거로 계량해 셰이커에 넣는다. 하프앤하프와 우유는 둘 중 하나만.', items: [['Sugar syrup', '설탕 시럽', 4 / 3, 'oz'], ['Half-and-half', '하프앤하프', 40, 'ml'], ['or milk of choice', '또는 원하는 우유', 100, 'ml']] },
        { en: 'Add some ice. Put on the top half of the shaker, then the small lid.', ko: '얼음을 넣고, 셰이커 윗부분을 덮은 다음 작은 뚜껑을 닫는다.' },
        { en: 'Shake carefully while holding the lid.', ko: '뚜껑을 잡고 조심해서 흔든다.' },
        { en: 'Pour into a serving cup.', ko: '서빙 컵에 옮겨 담는다.' }
      ]
    }
  ]
};
