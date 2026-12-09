import type { ImgHTMLAttributes } from "react";
import large0 from "@/assets/gallery/general_patient_ward_1777236735231.webp";
import small0 from "@/assets/gallery/general_patient_ward_1777236735231.small.webp";
import large1 from "@/assets/gallery/hospital_icu_ward_1777237063443.webp";
import small1 from "@/assets/gallery/hospital_icu_ward_1777237063443.small.webp";
import large2 from "@/assets/gallery/maternity_delivery_room_1777237046917.webp";
import small2 from "@/assets/gallery/maternity_delivery_room_1777237046917.small.webp";
import large3 from "@/assets/gallery/modern_hospital_reception_1777236657236.webp";
import small3 from "@/assets/gallery/modern_hospital_reception_1777236657236.small.webp";
import large4 from "@/assets/gallery/modern_operating_theater_1777236986447.webp";
import small4 from "@/assets/gallery/modern_operating_theater_1777236986447.small.webp";
import large5 from "@/assets/gallery/national-cancer-institute-aelk4Tn0vlI-unsplash.webp";
import small5 from "@/assets/gallery/national-cancer-institute-aelk4Tn0vlI-unsplash.small.webp";
import large6 from "@/assets/gallery/outpatient_area.webp";
import small6 from "@/assets/gallery/outpatient_area.small.webp";
import large7 from "@/assets/gallery/phlebotomy_room.webp";
import small7 from "@/assets/gallery/phlebotomy_room.small.webp";
import large8 from "@/assets/gallery/private_patient_room_1777236673043.webp";
import small8 from "@/assets/gallery/private_patient_room_1777236673043.small.webp";
import large9 from "@/assets/gallery/semi_private_ward.webp";
import small9 from "@/assets/gallery/semi_private_ward.small.webp";
import large10 from "@/components/ui/about.webp";
import small10 from "@/components/ui/about.small.webp";
import large11 from "@/components/ui/employer.webp";
import small11 from "@/components/ui/employer.small.webp";
import large12 from "@/components/ui/imageeight.webp";
import small12 from "@/components/ui/imageeight.small.webp";
import large13 from "@/components/ui/imagefive.webp";
import small13 from "@/components/ui/imagefive.small.webp";
import large14 from "@/components/ui/imagefour.webp";
import small14 from "@/components/ui/imagefour.small.webp";
import large15 from "@/components/ui/imagenine.webp";
import small15 from "@/components/ui/imagenine.small.webp";
import large16 from "@/components/ui/imageone.webp";
import small16 from "@/components/ui/imageone.small.webp";
import large17 from "@/components/ui/imageseven.webp";
import small17 from "@/components/ui/imageseven.small.webp";
import large18 from "@/components/ui/imagesix.webp";
import small18 from "@/components/ui/imagesix.small.webp";
import large19 from "@/components/ui/imagethree.webp";
import small19 from "@/components/ui/imagethree.small.webp";
import large20 from "@/components/ui/imagetwo.webp";
import small20 from "@/components/ui/imagetwo.small.webp";
import large21 from "@/components/ui/insurer.webp";
import small21 from "@/components/ui/insurer.small.webp";
import large22 from "@/components/ui/patient.webp";
import small22 from "@/components/ui/patient.small.webp";
import large23 from "@/components/ui/provider.webp";
import small23 from "@/components/ui/provider.small.webp";

const variants = new Map<string, string>([
  [large0, small0 + " 420w, " + large0 + " 600w"],
  [large1, small1 + " 420w, " + large1 + " 600w"],
  [large2, small2 + " 420w, " + large2 + " 600w"],
  [large3, small3 + " 420w, " + large3 + " 600w"],
  [large4, small4 + " 420w, " + large4 + " 600w"],
  [large5, small5 + " 420w, " + large5 + " 800w"],
  [large6, small6 + " 420w, " + large6 + " 800w"],
  [large7, small7 + " 420w, " + large7 + " 800w"],
  [large8, small8 + " 420w, " + large8 + " 600w"],
  [large9, small9 + " 420w, " + large9 + " 800w"],
  [large10, small10 + " 420w, " + large10 + " 1600w"],
  [large11, small11 + " 280w, " + large11 + " 667w"],
  [large12, small12 + " 420w, " + large12 + " 1024w"],
  [large13, small13 + " 420w, " + large13 + " 1024w"],
  [large14, small14 + " 420w, " + large14 + " 1000w"],
  [large15, small15 + " 420w, " + large15 + " 1024w"],
  [large16, small16 + " 420w, " + large16 + " 1000w"],
  [large17, small17 + " 420w, " + large17 + " 1024w"],
  [large18, small18 + " 420w, " + large18 + " 1000w"],
  [large19, small19 + " 420w, " + large19 + " 1024w"],
  [large20, small20 + " 420w, " + large20 + " 1024w"],
  [large21, small21 + " 420w, " + large21 + " 1500w"],
  [large22, small22 + " 420w, " + large22 + " 1600w"],
  [large23, small23 + " 420w, " + large23 + " 1500w"],
]);

export default function ResponsiveImage({
  src,
  srcSet,
  sizes,
  loading = "lazy",
  ...props
}: ImgHTMLAttributes<HTMLImageElement>) {
  const candidates = srcSet || (src ? variants.get(src) : undefined);
  return (
    <img
      {...props}
      src={src}
      loading={loading}
      decoding="async"
      srcSet={candidates}
      sizes={candidates ? sizes || "(max-width: 600px) 95vw, 800px" : undefined}
    />
  );
}
