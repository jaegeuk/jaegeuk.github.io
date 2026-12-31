// Oh Bar menu. To add a drink, copy one block below; the guest menu and
// the bartender recipes both read this file.
//   cat   : 'cocktail' | 'tea' | 'boba'
//   img   : 3:4 picture in bar/img/ (optional)    card: photo of the recipe card (optional)
//   steps : { en, ko, items: [[en, ko, amount for one glass, unit]] }
window.OHBAR = {
  cats: [
    { id: 'cocktail', en: 'Cocktails', ko: '칵테일' },
    { id: 'tea', en: 'Tea & latte', ko: '차 · 라떼' },
    { id: 'boba', en: 'Boba & milk tea', ko: '보바 · 밀크티' }
  ],
  drinks: [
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
