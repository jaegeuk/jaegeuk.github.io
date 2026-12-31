// Oh Bar menu. To add a drink, copy one block below; the guest menu and
// the bartender recipes both read this file.
//   cat   : 'cocktail' | 'mocktail' | 'leaf' | 'tea' | 'boba'
//   img   : 3:4 picture in bar/img/ (optional)    card: photo of the recipe card (optional)
//   steps : { en, ko, items: [[en, ko, amount for one glass, unit]] }
//           units: ml, g, scoop, shot, cube, dash, tsp, piece, leaf, count, top (= fill the glass)
window.OHBAR = {
  cats: [
    { id: 'cocktail', en: 'Cocktails', ko: '칵테일' },
    { id: 'mocktail', en: 'Mocktails', ko: '무알콜 칵테일' },
    { id: 'leaf', en: 'Hot tea', ko: '따뜻한 차' },
    { id: 'tea', en: 'Iced tea & latte', ko: '아이스티 · 라떼' },
    { id: 'boba', en: 'Boba & milk tea', ko: '보바 · 밀크티' }
  ],
  drinks: [
    {
      id: 'old-fashioned', cat: 'cocktail', en: 'Bourbon Old Fashioned', ko: '버번 올드 패션드',
      desc: { en: 'Bourbon stirred with sugar and bitters over one large ice cube, with orange peel.', ko: '버번에 설탕과 비터스를 넣고 큰 얼음 위에서 저어 오렌지 향을 입힌 칵테일.' },
      has: ['alcohol'],
      img: 'old-fashioned.svg',
      steps: [
        { en: 'Muddle in a rocks glass until the sugar dissolves.', ko: '온더록스 잔에 넣고 설탕이 녹을 때까지 으깬다.', items: [['Sugar cube', '각설탕', 1, 'cube'], ['Angostura bitters', '앙고스투라 비터스', 2, 'dash'], ['Water', '물', 1, 'tsp']] },
        { en: 'Add the bourbon and stir.', ko: '버번을 붓고 젓는다.', items: [['Bourbon', '버번 위스키', 60, 'ml']] },
        { en: 'Add one large ice cube and stir for 20 to 30 seconds, until well chilled.', ko: '큰 얼음 하나를 넣고 충분히 차가워지도록 20~30초 젓는다.' },
        { en: 'Twist the orange peel over the glass, rub it around the rim and drop it in.', ko: '오렌지 껍질을 잔 위에서 비틀어 향을 내고, 잔 입구에 문지른 뒤 넣는다.', items: [['Orange peel', '오렌지 껍질', 1, 'piece']] }
      ]
    },
    {
      id: 'mojito', cat: 'cocktail', en: 'Mojito', ko: '모히또',
      desc: { en: 'White rum with fresh mint, lime and soda.', ko: '화이트 럼에 민트와 라임, 탄산수를 더한 시원한 칵테일.' },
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
      has: ['nonalcoholic'],
      img: 'shirley-temple.svg',
      steps: [
        { en: 'Fill a tall glass with ice.', ko: '긴 잔에 얼음을 가득 채운다.' },
        { en: 'Pour in the grenadine and lime juice.', ko: '그레나딘 시럽과 라임즙을 붓는다.', items: [['Grenadine', '그레나딘 시럽', 30, 'ml'], ['Lime juice', '라임즙', 15, 'ml']] },
        { en: 'Slowly add the ginger ale and stir lightly.', ko: '진저에일을 천천히 붓고 가볍게 젓는다.', items: [['Ginger ale', '진저에일', 200, 'ml']] },
        { en: 'Garnish with a maraschino cherry.', ko: '마라스키노 체리를 올린다.', items: [['Maraschino cherry', '마라스키노 체리', 1, 'count']] }
      ]
    },
    {
      id: 'green-tea', cat: 'leaf', en: 'Green Tea', ko: '녹차',
      desc: { en: 'Fresh and grassy, brewed cooler so it stays sweet.', ko: '풋풋하고 산뜻한 차. 낮은 온도로 우려 떫지 않게.' },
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
      id: 'golden-spring', cat: 'tea', en: 'Golden Spring', ko: '골든 스프링',
      desc: { en: 'Osmanthus oolong shaken with pineapple puree.', ko: '계화 우롱차에 파인애플 퓌레를 넣고 흔든 아이스티.' },
      has: ['caffeine'],
      img: 'golden-spring.jpg', card: 'golden-spring-card.jpg',
      steps: [
        { en: 'Fill the shaker with tea.', ko: '셰이커에 차를 붓는다.', items: [['Osmanthus oolong tea', '계화 우롱차', 400, 'ml']] },
        { en: 'Measure with a jigger and add to the shaker.', ko: '지거로 계량해 셰이커에 넣는다.', items: [['Sugar', '설탕', 40, 'ml']] },
        { en: 'Add the pineapple puree.', ko: '파인애플 퓌레를 넣는다.', items: [['Pineapple puree', '파인애플 퓌레', 3, 'scoop']] },
        { en: 'Add some ice. Put on the top half of the shaker, then the small lid.', ko: '얼음을 넣고, 셰이커 윗부분을 덮은 다음 작은 뚜껑을 닫는다.' },
        { en: 'Shake carefully while holding the lid.', ko: '뚜껑을 잡고 조심해서 흔든다.' },
        { en: 'Pour into a serving cup.', ko: '서빙 컵에 옮겨 담는다.' }
      ]
    },
    {
      id: 'berry-merry', cat: 'tea', en: 'Berry Merry', ko: '베리 메리',
      desc: { en: 'Jasmine green tea with strawberry puree and orange juice.', ko: '재스민 녹차에 딸기 퓌레와 오렌지 주스.' },
      has: ['caffeine'],
      img: 'berry-merry.jpg', card: 'berry-merry-card.jpg',
      steps: [
        { en: 'Fill the shaker with tea.', ko: '셰이커에 차를 붓는다.', items: [['Jasmine green tea', '재스민 녹차', 400, 'ml']] },
        { en: 'Measure with a jigger and add to the shaker.', ko: '지거로 계량해 셰이커에 넣는다.', items: [['Sugar', '설탕', 40, 'ml'], ['Strawberry puree', '딸기 퓌레', 40, 'ml'], ['Orange juice', '오렌지 주스', 40, 'ml']] },
        { en: 'Add some ice. Put on the top half of the shaker, then the small lid.', ko: '얼음을 넣고, 셰이커 윗부분을 덮은 다음 작은 뚜껑을 닫는다.' },
        { en: 'Shake carefully while holding the lid.', ko: '뚜껑을 잡고 조심해서 흔든다.' },
        { en: 'Pour into a serving cup.', ko: '서빙 컵에 옮겨 담는다.' }
      ]
    },
    {
      id: 'matcha-cream-latte', cat: 'tea', en: 'Matcha Cream Latte', ko: '말차 크림 라떼',
      desc: { en: 'Iced milk and espresso under a layer of matcha cream.', ko: '차가운 우유와 에스프레소 위에 말차 크림을 올린 라떼.' },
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
      has: ['caffeine', 'dairy'],
      img: 'osmanthus-oolong-milk-tea.jpg', card: 'osmanthus-oolong-milk-tea-card.jpg',
      steps: [
        { en: 'Fill the shaker with tea.', ko: '셰이커에 차를 붓는다.', items: [['Osmanthus oolong tea', '계화 우롱차', 350, 'ml']] },
        { en: 'Measure with a jigger and add to the shaker. Use half-and-half or milk, not both.', ko: '지거로 계량해 셰이커에 넣는다. 하프앤하프와 우유는 둘 중 하나만.', items: [['Sugar', '설탕', 40, 'ml'], ['Half-and-half', '하프앤하프', 40, 'ml'], ['or milk of choice', '또는 원하는 우유', 100, 'ml']] },
        { en: 'Add some ice. Put on the top half of the shaker, then the small lid.', ko: '얼음을 넣고, 셰이커 윗부분을 덮은 다음 작은 뚜껑을 닫는다.' },
        { en: 'Shake carefully while holding the lid.', ko: '뚜껑을 잡고 조심해서 흔든다.' },
        { en: 'Pour into a serving cup.', ko: '서빙 컵에 옮겨 담는다.' }
      ]
    }
  ]
};
