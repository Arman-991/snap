import clothesMensImg from '../assets/images/clothes_mens_wear_1796456896529.jpg';
import clothesWomensImg from '../assets/images/clothes_womens_fashion_1796456896772.jpg';
import deptClothesImg from '../assets/images/dept_clothes_1796396835547.jpg';
import cosmeticsSkincareImg from '../assets/images/cosmetics_skincare_set_1796456896786.jpg';
import cosmeticsPerfumeImg from '../assets/images/cosmetics_perfume_makeup_1796456897417.jpg';
import deptCosmeticsImg from '../assets/images/dept_cosmetics_1796396834153.jpg';
import electronicsMobileImg from '../assets/images/electronics_mobile_audio_1796456898768.jpg';
import electronicsPowerImg from '../assets/images/electronics_power_accessories_1796456899214.jpg';
import deptElectronicsImg from '../assets/images/dept_electronics_1796396835832.jpg';
import { FOOD_CATEGORY_IMAGES } from './foodAssets';
import { HOME_CATEGORY_IMAGES } from './homeAssets';
import type { DepartmentSeedImageMap } from './departmentSeedsPure';

export const DEPARTMENT_SEED_IMAGES: DepartmentSeedImageMap = {
  // Food & Restaurants (6 dedicated studio photos)
  'food-kurdish': FOOD_CATEGORY_IMAGES['food-kurdish'],
  'food-grill': FOOD_CATEGORY_IMAGES['food-grill'],
  'food-burgers': FOOD_CATEGORY_IMAGES['food-burgers'],
  'food-pizza': FOOD_CATEGORY_IMAGES['food-pizza'],
  'food-shawarma': FOOD_CATEGORY_IMAGES['food-shawarma'],
  'food-desserts': FOOD_CATEGORY_IMAGES['food-desserts'],

  // Clothes (3 cohesive local fashion studio photos)
  'clothes-men': clothesMensImg,
  'clothes-women': clothesWomensImg,
  'clothes-kids': deptClothesImg,
  'clothes-shoes': clothesMensImg,
  'clothes-modest': clothesWomensImg,
  'clothes-accessories': deptClothesImg,

  // Cosmetics (3 cohesive local beauty studio photos)
  'cosmetics-skincare': cosmeticsSkincareImg,
  'cosmetics-makeup': cosmeticsPerfumeImg,
  'cosmetics-perfumes': cosmeticsPerfumeImg,
  'cosmetics-haircare': deptCosmeticsImg,
  'cosmetics-bodycare': cosmeticsSkincareImg,
  'cosmetics-grooming': deptCosmeticsImg,

  // Home (6 dedicated studio photos)
  'home-cookware': HOME_CATEGORY_IMAGES['home-cookware'],
  'home-tea-coffee': HOME_CATEGORY_IMAGES['home-tea-coffee'],
  'home-bedding': HOME_CATEGORY_IMAGES['home-bedding'],
  'home-storage': HOME_CATEGORY_IMAGES['home-storage'],
  'home-decor': HOME_CATEGORY_IMAGES['home-decor'],
  'home-appliances': HOME_CATEGORY_IMAGES['home-appliances'],

  // Electronics (3 cohesive local tech studio photos)
  'elec-phones': electronicsMobileImg,
  'elec-chargers': electronicsPowerImg,
  'elec-audio': electronicsMobileImg,
  'elec-watches': electronicsMobileImg,
  'elec-powerbanks': electronicsPowerImg,
  'elec-accessories': deptElectronicsImg,
};
