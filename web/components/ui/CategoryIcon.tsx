import type { SubscriptionCategory } from "@/lib/types";
import { Icon } from "./Icon";
import type { IconName } from "./icons.generated";

const CAT_CLASS: Record<SubscriptionCategory, string> = {
  streaming_video: "cat-icon--cinema",
  streaming_music: "cat-icon--music",
  cloud_storage:   "cat-icon--cloud",
  education:       "cat-icon--edu",
  gaming:          "cat-icon--gaming",
  food_delivery:   "cat-icon--alert",
  productivity:    "cat-icon--info",
  reading:         "cat-icon--cinema-2",
  other:           "cat-icon--info",
};

const SIZE_CLASS: Record<"sm" | "md" | "lg", string> = {
  sm: "cat-icon--sm",
  md: "cat-icon--md",
  lg: "cat-icon--lg",
};

const CAT_ICON: Record<SubscriptionCategory, IconName> = {
  streaming_video: "film",
  streaming_music: "music",
  cloud_storage:   "cloud",
  education:       "graduation-cap",
  gaming:          "gamepad-2",
  food_delivery:   "utensils",
  productivity:    "briefcase",
  reading:         "book-open",
  other:           "circle-ellipsis",
};

interface Props {
  category: SubscriptionCategory;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function CategoryIcon({ category, size = "md", className = "" }: Props) {
  const catClass = CAT_CLASS[category] ?? "cat-icon--info";
  const sizeClass = SIZE_CLASS[size];
  return (
    <div className={`cat-icon ${sizeClass} ${catClass} ${className}`}>
      <Icon name={CAT_ICON[category] ?? "circle-ellipsis"} />
    </div>
  );
}
