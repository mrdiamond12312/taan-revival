/** As written on the original's name plates, which are pictures: nothing in its tables has them. */
const MAP_NAMES: Partial<Record<string, string>> = {
  allrandom: 'Ngẫu nhiên',
  booche: 'Cánh quạt',
  building: 'Tháp cổ đại',
  cave: 'Động băng',
  cloud: 'Hẻm núi mây',
  concert: 'Hòa nhạc',
  grapes: 'Vòng tròn',
  hallowin: 'Halloween',
  icasotrain: 'Xe lửa',
  icecastle: 'Lâu đài',
  jack: 'Cây đậu thần',
  jungle: 'Rừng rậm',
  kkokko: 'Công trường',
  maple: 'Giấc mơ nấm',
  opera: 'Nhà hát',
  piramid: 'Tàn tích cổ',
  rainbow_edit: 'Thung lũng',
  rarabai: 'Công viên',
  scarecrow1: 'Bù nhìn chiến 1',
  scarecrow2: 'Bù nhìn chiến 2',
  shuruk: 'Cây cầu đá',
  sorrytreemap: 'Rừng già',
  temple: 'Ngôi đền cổ',
  treasure: 'Thuyền đắm',
  yellowdream: 'Kẹo ngọt',
};

/** A few maps have no plate: those go by their id. */
export const getMapName = (mapId: string): string => MAP_NAMES[mapId] ?? mapId;
