import foodBaklavaCafeImg from '../assets/images/food_baklava_cafe_1796454953287.jpg';
import foodChickenShawarmaImg from '../assets/images/food_chicken_shawarma_1796454952295.jpg';
import foodKebabGrillImg from '../assets/images/food_kebab_grill_1796454950166.jpg';
import foodKurdishPlatterImg from '../assets/images/food_kurdish_platter_1796454950464.jpg';
import foodSmashBurgerImg from '../assets/images/food_smash_burger_1796454951412.jpg';
import foodWoodfiredPizzaImg from '../assets/images/food_woodfired_pizza_1796454951270.jpg';
import type { FoodCategoryId } from './foodSeedData';

export const FOOD_CATEGORY_IMAGES: Record<FoodCategoryId, string> = {
  'food-kurdish': foodKurdishPlatterImg,
  'food-grill': foodKebabGrillImg,
  'food-burgers': foodSmashBurgerImg,
  'food-pizza': foodWoodfiredPizzaImg,
  'food-shawarma': foodChickenShawarmaImg,
  'food-desserts': foodBaklavaCafeImg,
};
