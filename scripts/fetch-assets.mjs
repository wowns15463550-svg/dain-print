// 사진 원본(힉스필드 생성 이미지)을 내려받아 public/assets 에 webp 로 저장한다.
// 이미 있는 파일은 건너뛴다. 사진을 바꾸려면 public/assets 의 파일을 같은 이름으로 덮어쓰면 된다.
import sharp from "sharp";
import { existsSync, mkdirSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const BASE = "https://d8j0ntlcm91z4.cloudfront.net/user_3JLMWZZfNQHwBM2wE2jmL8UkvQ6/";
const OUT = "public/assets/";

// [파일 이름, 원본, 옵션]
const ASSETS = [
  ["hero-presses-r.webp", "hf_20261005_011758_6128b414-34ea-47d0-8d4c-e3b5895a2fba", { crop: { left: 380, top: 0, width: 964, height: 752 } }],
  ["h-output.webp", "hf_20261005_023107_87b9025a-9c0a-4ab0-8ef8-ece5e48d58aa"],
  ["h-binder.webp", "hf_20261005_023108_210f7fe5-0144-4780-b01a-c911f48cb86d"],
  ["h-cutter.webp", "hf_20261005_023108_a5303d10-ee83-4a3a-bd86-f5ff7219707b"],
  ["h-handover.webp", "hf_20261005_022339_bc4632da-9c4c-4028-a1c2-794cf8e039ed"],
  ["m-konica.webp", "hf_20261005_011757_505ab3af-c381-46cb-882b-8ac2a3654a6e"],
  ["m-canon.webp", "hf_20261005_011758_960d8cfc-208a-4c38-9fdf-490316c42a35"],
  ["l-perfect.webp", "hf_20261005_015338_24c3ca77-1a59-4ab7-b185-e091013b150a"],
  ["l-saddle.webp", "hf_20261005_011758_bc28e8f4-db2d-4650-b070-5935ec3e61d1"],
  ["l-spiral.webp", "hf_20261005_011758_dff2b8c7-3e11-4f5d-ba30-53341ca5e185"],
  ["l-flyer.webp", "hf_20261005_015338_7497ad15-01b4-4957-bcf2-5f97527e1f45"],
  ["l-card.webp", "hf_20261005_011757_21ca3f2c-8db0-42a6-8c6a-f38136370beb"],
  ["l-poster.webp", "hf_20261005_011758_cda70807-e770-4b51-8aac-1d61a17c5fae"],
  ["studio.webp", "hf_20261005_011759_8dbae3cf-edcf-4fd5-95ff-e1a06837a009"],
  ["step1.webp", "hf_20261005_020240_4cc2bee7-2419-4620-95c0-110d7658ef85", { max: 1100 }],
  ["step2.webp", "hf_20261005_020240_f68205dc-c274-4a27-a988-efce9ac85721", { max: 1100 }],
  ["step3.webp", "hf_20261005_020239_26c9e1fe-0ff7-4e19-a539-45bb82654141", { max: 1100 }],
  ["step4.webp", "hf_20261005_020240_1eb41ac2-028f-4f00-b621-e731b1ae56b5", { max: 1100 }],
  ["step5.webp", "hf_20261005_020239_1537bdae-7aef-41a8-bcad-eba877f6b880", { max: 1100 }],
  ["paper-mojo.webp", "hf_20261005_152325_25bd3e4f-bb5d-4bd2-9586-1cd623426c6e"],
  ["paper-mojo-use.webp", "hf_20261005_152327_98ef12a4-aaea-4c3b-9f4c-9e5a6eb69d59"],
  ["paper-snow.webp", "hf_20261005_152324_56f4e483-c4bb-4918-8e9b-8ffc66c5d8ad"],
  ["paper-snow-use.webp", "hf_20261005_152325_b08d0b6d-8529-46b8-ac3a-85f2017bfb28"],
  ["paper-rdv.webp", "hf_20261005_152324_02b8ead8-5bd1-4dc3-a617-4be190642603"],
  ["paper-snow2.webp", "hf_20261005_155137_26c57dcb-c234-49dd-8059-62f433e4e23a"],
  ["paper-rdv2.webp", "hf_20261005_155137_611c1365-96fe-414c-9dd1-5d3fc6b6c0be"],
  ["m-binder.webp", "hf_20261006_051359_fa59b171-cc67-4b9c-875f-b077fc5a9043", { max: 900 }],
  ["m-cutter.webp", "hf_20261006_051400_8616e514-e826-409b-a087-69e7c51f0efa", { max: 900 }],
  ["m-lami.webp", "hf_20261006_051358_bf8b8dad-3e5e-4d57-99b7-4a03c0c0c1cd", { max: 900 }],
  ["m-punch.webp", "hf_20261006_051358_e2110e8f-155e-4b6c-a90f-1164d4952932", { max: 900 }],
  ["l-spiral2.webp", "hf_20261006_081042_d10bb0dc-6dd8-4387-8227-7f63877b43bf", { max: 1100 }],
  ["l-spiral-x.webp", "hf_20261006_081042_0426b607-a67b-4e2a-b3f8-57e611fc4e9a", { max: 1400 }],
  ["g1.webp", "hf_20261006_151838_78aff8da-a601-421d-b378-fac6c8a6e6ef", { max: 900 }],
  ["g2.webp", "hf_20261006_151836_263c6ef9-63e6-4bcc-bfb5-c969913cff09", { max: 900 }],
  ["g3.webp", "hf_20261006_151837_92e9b334-dd4e-45eb-acfc-9b9bcdb2dabd", { max: 900 }],
  ["g4.webp", "hf_20261006_151839_e55b83d1-0223-4078-beee-08404738892b", { max: 900 }],
  ["g5.webp", "hf_20261006_151837_91059842-284b-41d3-985f-669a0a20e63a", { max: 900 }],
  ["g6.webp", "hf_20261006_151836_ad665605-e598-42d5-a7de-14d2e306f6fc", { max: 900 }],
  ["g7.webp", "hf_20261006_151835_3aef1160-6ae8-4cbc-bbe8-14ece507403f", { max: 900 }],
  ["g8.webp", "hf_20261006_151837_f862c59d-708b-4c6a-8da6-574214f903be", { max: 900 }],
  ["g9.webp", "hf_20261006_151836_37fc1cbb-8c98-4287-a90f-c7eec9f4dd42", { max: 900 }],
  ["m-crease.webp", "hf_20261006_153722_ce2600d2-9425-4224-9414-d03d4399f84c", { max: 900 }],
  ["m-binder2.webp", "hf_20261006_153721_7409483e-c19a-4ebb-ad88-d9397af18322", { max: 900 }],
  ["m-cutter2.webp", "hf_20261006_153719_a7464c47-fab3-4fc0-a871-af84fad5efce", { max: 900 }],
  ["m-lami2.webp", "hf_20261006_153721_d2089edf-b2b7-4bb0-9656-a464c40aec1c", { max: 900 }],
  ["m-punch2.webp", "hf_20261006_153719_e4c1ed9b-98bb-498f-9264-65f20c054a52", { max: 900 }],
  ["m-punch3b.webp", "hf_20261007_012943_c64a99f9-b236-445e-9ba1-a1a2a64d5962", { max: 900 }],
  ["l-form.webp", "hf_20261007_020853_c29e141b-abe2-4c71-96ca-14c71092e93f", { max: 1120 }],
  ["ev1.webp", "hf_20261006_153720_23c80ece-9c6b-4861-8cec-3652eec04103", { max: 900 }],
  ["ev2.webp", "hf_20261006_153722_0a1a3250-78bd-4750-af52-88096ce340b9", { max: 900 }],
  ["ev3.webp", "hf_20261006_153720_4bb89304-6a4b-43f3-a5e8-1e10332c3c61", { max: 900 }],
  ["paper-mcopy.webp", "hf_20261006_051358_c636bbe0-84d1-4e09-857f-8ee39116155c", { max: 1100 }],
  ["paper-mcopy-use.webp", "hf_20261006_051359_c930b50e-082f-4564-a314-c3034b4d1a83", { max: 1100 }],
  ["paper-rdv-use.webp", "hf_20261005_152323_8b74e69e-b132-4bc3-8928-e425fa3a62ad"],
  ["check-bleed.webp", "hf_20261005_152323_c2433ce1-5299-40e5-aa58-ad935d7e3043", { max: 1100 }],
  ["check-safe.webp", "hf_20261005_152325_75670b4d-59b9-4134-810d-37a0f5e91bf4", { max: 1100 }],
  ["check-dpi.webp", "hf_20261005_152322_f4acbd04-35fa-4437-b12c-3dafc0f9a2e8", { max: 1100 }],
  ["check-cmyk.webp", "hf_20261005_152324_187067af-af4e-4ca5-95ea-ffdcb70135e2", { max: 1100 }],
  ["check-font.webp", "hf_20261005_152325_91dc3e70-2cb6-48aa-88a4-81cff45abf77", { max: 1100 }],
  ["check-order.webp", "hf_20261005_152324_f81fc9fa-b6e6-4731-aae8-abf9a6e24865", { max: 1100 }],
  ["l-invite.webp", "hf_20261005_152331_f2b83398-7c25-4582-8b25-f338ef8a3c5b"],
  ["recv-pickup.webp", "hf_20261018_091407_1e26eb64-3a85-4aab-a0a4-aa4b87634fd1", { max: 240 }],
  ["recv-parcel.webp", "hf_20261018_091409_21978b34-3837-421b-a3f7-bfb5bb0f9967", { max: 240 }],
  ["recv-quick.webp", "hf_20261018_091411_5710cd02-60f5-40f1-8855-93afa12ed2e9", { max: 240 }],
  ["recv-pickup2.webp", "hf_20261114_154449_28eab297-fe9f-4651-a72a-f32d7357a518", { max: 480 }],
  ["closed-bow-a.webp", "hf_20261128_043259_42d9bd56-8318-4b61-a3d7-8c9333f9793a", { max: 640 }],
  ["closed-bow-b.webp", "hf_20261128_043258_942d6fc8-813b-4a45-8275-6e54d9231642", { max: 640 }],
  ["pf-parts-b.webp", "hf_20261214_143755_64736689-f90d-42a7-8436-2719a92f9786", { max: 640 }],
  // 주문 관리(/orders/) 아이콘 — 힉스필드 2026-12-21
  ["oi-parcel.webp", "hf_20261221_131545_c62eae5a-cfda-464b-b044-fe8e3e3f3b46", { max: 192 }],
  ["oi-quick.webp", "hf_20261221_131545_76916e10-46d5-4855-b825-ca9cde101fcf", { max: 192 }],
  ["oi-visit.webp", "hf_20261221_131541_61fd0cf6-7991-4067-93e7-99e336ca325a", { max: 192 }],
  ["oi-saddle.webp", "hf_20261221_131547_2bd28d66-7a67-4c30-ac8c-1875cd7c3fa1", { max: 192 }],
  ["oi-perfect.webp", "hf_20261221_131542_3cd6eb4b-abce-4c43-be0a-2fc25ee0f665", { max: 192 }],
  ["oi-spring.webp", "hf_20261221_131542_ea672074-6f06-4a3a-809f-70df1dcb6497", { max: 192 }],
  ["oi-flyer.webp", "hf_20261221_131544_f3c28321-2045-4fde-b774-d8323690ab1d", { max: 192 }],
  ["oi-card.webp", "hf_20261221_131547_3b98c80d-73fd-4892-8440-8b5b984e82c3", { max: 192 }],
  ["oi-poster.webp", "hf_20261221_131547_dd613499-9268-429b-b0a2-0664ce64f9ea", { max: 192 }],
  ["oi-leaflet.webp", "hf_20261221_131544_5d923b1e-de56-4859-8b7d-84d70b436fba", { max: 192 }],
  ["oi-form.webp", "hf_20261221_131546_f57293b5-80db-47df-8367-97329bcf9ff8", { max: 192 }],
  ["recv-parcel2.webp", "hf_20261114_154448_5cecf579-df98-4d4a-a780-725edc418a85", { max: 480 }],
  ["recv-quick2.webp", "hf_20261114_154448_bfdd301d-ba5d-4b1d-af62-8ff4f339a036", { max: 480 }],
  ["order-hero2.webp", "hf_20261018_093613_3a8d72b1-6eaa-4871-81ee-f276b74d78e1", { max: 1168 }],
  ["l-perfect2.webp", "hf_20261018_094037_04e3bdba-043f-40f2-b4bf-65cdb6a2b057", { max: 1100 }],
  ["m-cardcutter2a.webp", "hf_20261030_163438_dcae46c9-12a1-4cac-b6e1-cd8f971b55c4", { max: 900 }],
  ["paper-u-snow.webp", "hf_20261031_055331_c14d4fc6-936b-4e14-b08b-cd3fe5c1b6c6", { max: 1100 }],
  ["paper-u-rdv.webp", "hf_20261031_055331_834b3ceb-639f-411b-8585-7804d5b34775", { max: 1100 }],
  ["paper-u-mojo.webp", "hf_20261031_055332_57003dbc-7000-4394-90fb-90427ea0f1c4", { max: 1100 }],
  ["paper-u-mcopy.webp", "hf_20261031_055332_87a9c8a5-1db3-429b-a4c3-ea188fdfebf0", { max: 1100 }],
  ["paper-v-snow.webp", "hf_20261031_060121_c7170f26-afe9-47b5-9e67-13b4c724dfdb", { max: 1100 }],
  ["paper-v-rdv.webp", "hf_20261031_060122_4546f390-0ed2-497e-9ded-d92be1c6b956", { max: 1100 }],
  ["paper-v-mojo.webp", "hf_20261031_060121_9bf8a570-6515-4e0d-a6d5-8157a0d9c729", { max: 1100 }],
  ["paper-v-mcopy.webp", "hf_20261031_060121_704c68f8-8271-483c-8de7-139292aba40c", { max: 1100 }],
  ["paper-w-mojo.webp", "hf_20261031_060248_3b9621e2-5854-4149-95ff-1e78ac921e6d", { max: 1100 }],
  ["paper-w-mojo-b.webp", "hf_20261031_060249_42782ffa-b0bc-49ef-aa61-17350701c86c", { max: 1100 }],
  ["paper-x-mojo.webp", "hf_20261031_060407_9da6d8c6-c00d-425b-923a-62005f63d74a", { max: 1100 }],
  ["paper-x-mojo-b.webp", "hf_20261031_060407_25145122-737f-4469-b78a-069717ee96b5", { max: 1100 }],
  ["paper-y-rdv.webp", "hf_20261031_105718_d111ea0c-65a8-4207-82c8-ea4175454519", { max: 1100 }],
  ["paper-y-mojo.webp", "hf_20261031_105718_c43d2596-885a-4359-a59d-b5df5e6558ff", { max: 1100 }],
  ["paper-y-mcopy.webp", "hf_20261031_105719_4ce181be-cd3c-4fb3-ace1-45a2ce585e31", { max: 1100 }],
  ["mock-card-1.webp", "hf_20261031_145115_e2a7ae3d-b333-41ce-95de-c33d14e61b46", { max: 1000 }],
  ["mock-card-2.webp", "hf_20261031_145115_5f7d1e19-7c75-4eae-bc6e-f7856080839e", { max: 1000 }],
  ["mock-card-3.webp", "hf_20261031_145114_def812d6-5689-48c5-ab70-9f46d2beea31", { max: 1000 }],
  ["mock-book-1.webp", "hf_20261031_145209_f47f4817-673d-4e6a-ae97-e56b72e8e372", { max: 1000 }],
  ["mock-book-2.webp", "hf_20261031_145115_427173ea-ac43-4748-9e8d-1a313eea7b8c", { max: 1000 }],
  ["mock-flyer-gym.webp", "hf_20261031_145116_b6dde873-3df2-4d1e-b24f-41ff816ab5b4", { max: 1000 }],
  ["mock-flyer-pest.webp", "hf_20261031_145115_a65cc4c6-763a-4321-b9d5-c1db2996ac61", { max: 1000 }],
  ["mock-flyer-salon.webp", "hf_20261031_145115_e30e5fc8-5cb5-4519-81dc-a8af65b85c03", { max: 1000 }],
  ["mock-saddle.webp", "hf_20261031_145116_2cffddda-09fa-4e41-adad-8387cbba3548", { max: 1000 }],
  ["mock-booklet.webp", "hf_20261031_145116_9672f190-aad6-4284-ae14-94f47139c5dd", { max: 1000 }],
  ["mock-bifold-1.webp", "hf_20261031_145211_09b34382-b61b-4b3d-b009-e3b8cbb591e4", { max: 1000 }],
  ["mock-bifold-2.webp", "hf_20261031_145211_1288e5da-88f1-423b-b4f0-641b09b0eadc", { max: 1000 }],
  ["mock-postcard.webp", "hf_20261031_145211_d820ac10-97f3-49de-b5ef-dd3b97b91a27", { max: 1000 }],
  ["mock-trifold-1.webp", "hf_20261031_115156_262bf2d8-20ae-4118-979a-80a08b15a6f6", { max: 1000 }],
  ["mock-trifold-2.webp", "hf_20261031_115155_d1d6c327-42db-4705-934f-4a83a3b87266", { max: 1000 }],
  ["mock-trifold-3.webp", "hf_20261031_115156_61c0ac32-662d-4847-8c7e-639df278808a", { max: 1000 }],
  ["mock-poster-p1.webp", "hf_20261031_160426_00dbcb52-7402-462f-b029-fbc737f1da19", { max: 1000 }],
  ["mock-poster-p2.webp", "hf_20261031_160426_d5bb07d6-0531-40d8-910b-d6cf838205a8", { max: 1000 }],
  ["mock-poster-p3.webp", "hf_20261031_160426_80f4067f-c1c5-4e00-91f6-6dfd63ca1973", { max: 1000 }],
  ["mock-spring-1.webp", "hf_20261031_162401_397479d5-6e28-429f-aa81-6e846c82f805", { max: 1000 }],
  ["mock-spring-2.webp", "hf_20261031_162402_1823e37b-dd02-49fb-abb5-38b118c18c2d", { max: 1000 }],
  ["card-dain.webp", "hf_20261031_055331_79e07fee-8252-4631-8adf-c1973f5707e8", { max: 1100 }],
  ["card-s1.webp", "hf_20261031_053814_21e4d853-a50c-49bd-b9e6-f966e8f84348", { max: 1100 }],
  ["card-s2.webp", "hf_20261031_053814_8b128734-e7f6-443c-b926-fea9cb0e1c73", { max: 1100 }],
  ["card-s3.webp", "hf_20261031_053814_f7855916-83bd-40a7-ae80-6aa39e52a9e2", { max: 1100 }],
  ["card-s4.webp", "hf_20261031_053814_3d9be0a0-8cd6-4d26-b327-535b46ebab7e", { max: 1100 }],
  ["m-cardcutter2b.webp", "hf_20261030_163437_828364d2-b7b9-4a3b-852a-7a803fe16264", { max: 900 }],
  // 작업 과정 5단계: 다인이·준이 그림(영상의 첫 화면으로도 씀)
  ["step-c1.webp", "hf_20261113_204743_de39d12f-bfc9-49b2-a8b1-01e1873a66a7", { max: 720 }],
  ["step-c2.webp", "hf_20261113_204744_7f92bdde-fc33-43c3-bb06-cb3824dc3382", { max: 720 }],
  ["step-c3.webp", "hf_20261113_204744_150855af-28da-4536-aa72-656d69972621", { max: 720 }],
  ["step-c4.webp", "hf_20261113_204744_3100a049-af58-41d5-9cbd-50c413a76f69", { max: 720 }],
  ["step-c5.webp", "hf_20261113_204745_69867d30-0045-4641-a9b8-4b933b9c9b16", { max: 720 }],
  // 파일 검사 책상 테마 (2026-12-23)
  // 파일 검사 책상 바닥: 위에서 똑바로 찍은 사진 (360°로 돌려도 안 늘어남)
  ["pv-top-wood.webp", "hf_20261223_105531_3dd56d29-f58d-4438-85ed-74fbc9e64645.ebbb24e18730792b76c9ea0f602b75db744d1b5a71d4db4cf864a96583c85796", { max: 2048 }],
  ["pv-top-linen.webp", "hf_20261223_105532_d65dc8a6-6501-49f2-a1de-91d089240970.3dec0e5304f6549861ec604d70b163bd2b9cfa1fde59ffce19e3a9539539b4f6", { max: 2048 }],
  // 파일 검사 책상 둘레의 방 (초점 나간 실내, 힉스필드)
  ["pv-room-wood.webp", "hf_20261223_113810_80f4784d-32d6-412b-aa5f-e8ae927a2a63.609bc1cf8da8a4c60c2c1ba174b78b7c0cd78b6dcf1518fc65402d59a87079c9", { max: 2048 }],
  ["pv-room-mat.webp", "hf_20261223_113811_7892fdfb-ac4d-4f35-8710-bacff520e6a2.c1b25d27984b8bf7e82d0d7e9c594f11d6e76f9579893b18cc24e6d97c142b34", { max: 2048 }],
  ["pv-room-linen.webp", "hf_20261223_113812_8a25ede2-58d1-4058-bf92-a3c6a210e64b.0090b1386f86759e4b1213d9d7c2ffe555513606b88f236d516eca2c39c91095", { max: 2048 }],
  // 책 미리보기의 3D 방: 벽 네 면(똑바로 찍은 사진) + 바닥
  ["pv-wall-n.webp", "hf_20261223_144407_1ac39400-fe8b-43b1-9cf9-1dcc24c7d9d0", { max: 4096 }],
  ["pv-wall-e.webp", "hf_20261223_144453_cb2f1d72-6afb-47ab-8a9e-1587192bc5db", { max: 4096 }],
  ["pv-wall-s.webp", "hf_20261223_144452_2a1a8484-f75c-4ca4-8f78-9e83b42f99c5", { max: 4096 }],
  ["pv-wall-w.webp", "hf_20261223_144453_b7d2edcd-dd26-4ad5-af7b-59bbcd0ca143", { max: 4096 }],
  ["pv-room-floor.webp", "hf_20261223_144424_9c613d84-b3ac-432c-95c9-147c70c7a2c6", { max: 2048 }],
];

// 작업 과정 짧은 영상(5초) — 있으면 건너뛰고, 받다가 실패해도 배포는 막지 않는다
const VIDEOS = [
  ["step-c1.mp4", "hf_20261113_221607_7ddb1cfe-dc41-4061-b0b4-dee006594372"],
  ["step-c2.mp4", "hf_20261113_221605_fa236eff-159a-4334-b0d0-e367dd867126"],
  ["step-c3.mp4", "hf_20261113_221605_e17e5546-1025-4880-8dd2-9301c820a676"],
  ["step-c4.mp4", "hf_20261113_221605_73afb7fa-4ba6-4ee0-a655-ef443151e455"],
  ["step-c5.mp4", "hf_20261113_221605_cf3aa7f9-46f6-4f0c-a8ef-78c27ebb9dde"],
  // 주문서 '당일 인쇄'를 고르면 나오는 급한 영상(땀 흘리며 뛰어다니는 준이·다인이, 8초)
  ["order-hero-rush.mp4", "hf_20261114_152131_ebd34681-fc7f-4b02-8e14-c8d7c28e5bc3", { max: 960 }],
];

mkdirSync(OUT, { recursive: true });
let fetched = 0;

async function source(id) {
  const res = await fetch(BASE + id + ".png");
  if (!res.ok) throw new Error(`download failed ${res.status}: ${id}`);
  return Buffer.from(await res.arrayBuffer());
}

for (const [name, id, opt = {}] of ASSETS) {
  if (existsSync(OUT + name)) continue;
  let img = sharp(await source(id));
  if (opt.crop) img = img.extract(opt.crop);
  if (opt.max) img = img.resize({ width: opt.max, height: opt.max, fit: "inside", withoutEnlargement: true });
  await img.webp({ quality: 82 }).toFile(OUT + name);
  fetched++;
  console.log("saved", name);
}

for (const [name, id, opt = {}] of VIDEOS) {
  if (existsSync(OUT + name)) continue;
  try {
    const res = await fetch(BASE + id + ".mp4");
    if (!res.ok) throw new Error(`download failed ${res.status}: ${id}`);
    const raw = OUT + "tmp-" + name;
    writeFileSync(raw, Buffer.from(await res.arrayBuffer()));
    // 가볍게 다시 인코딩(소리 없음, 720px, 웹 재생용). ffmpeg 가 없으면 원본 그대로 쓴다
    const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", raw, "-an", "-vf", `scale='min(${opt.max ?? 720},iw)':-2`, "-c:v", "libx264", "-preset", "veryfast", "-crf", "28", "-pix_fmt", "yuv420p", "-movflags", "+faststart", OUT + name]);
    if (r.status === 0) unlinkSync(raw);
    else renameSync(raw, OUT + name);
    fetched++;
    console.log("saved", name);
  } catch (e) {
    console.warn("skip video", name, String(e));
  }
}

// 링크 미리보기 이미지 (1200x630)
if (!existsSync(OUT + "og.jpg")) {
  const buf = await source("hf_20261005_011758_6128b414-34ea-47d0-8d4c-e3b5895a2fba");
  await sharp(buf).extract({ left: 380, top: 0, width: 964, height: 752 }).resize(1200, 630, { fit: "cover", position: "centre" }).jpeg({ quality: 82 }).toFile(OUT + "og.jpg");
  fetched++;
  console.log("saved og.jpg");
}
console.log(fetched ? `fetched ${fetched} file(s)` : "all assets present");
