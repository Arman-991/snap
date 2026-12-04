import deptClothesImg from '../assets/images/dept_clothes_1796396835547.jpg';
import deptCosmeticsImg from '../assets/images/dept_cosmetics_1796396834153.jpg';
import deptElectronicsImg from '../assets/images/dept_electronics_1796396835832.jpg';
import deptFoodRestaurantsImg from '../assets/images/dept_food_restaurants_1796396835907.jpg';
import deptGroceryImg from '../assets/images/dept_grocery_1796396833948.jpg';
import deptHomeImg from '../assets/images/dept_home_1796396835071.jpg';
import type { DepartmentId } from '../types/grocery';

export const DEPARTMENT_DEFAULT_IMAGES: Record<DepartmentId, string> = {
  grocery: deptGroceryImg,
  clothes: deptClothesImg,
  cosmetics: deptCosmeticsImg,
  home: deptHomeImg,
  electronics: deptElectronicsImg,
  'food-restaurants': deptFoodRestaurantsImg,
};
