import cookwareImg from '../assets/images/home_cookware_kitchen_1796455361482.jpg';
import teaCoffeeImg from '../assets/images/home_tea_coffee_1796455362379.jpg';
import beddingImg from '../assets/images/home_bedding_towels_1796455362727.jpg';
import storageImg from '../assets/images/home_storage_organizers_1796455364115.jpg';
import decorImg from '../assets/images/home_decor_lighting_1796455364603.jpg';
import appliancesImg from '../assets/images/home_small_appliances_1796455364428.jpg';
import type { HomeCategoryId } from './homeSeedData';

export const HOME_CATEGORY_IMAGES: Record<HomeCategoryId, string> = {
  'home-cookware': cookwareImg,
  'home-tea-coffee': teaCoffeeImg,
  'home-bedding': beddingImg,
  'home-storage': storageImg,
  'home-decor': decorImg,
  'home-appliances': appliancesImg,
};
