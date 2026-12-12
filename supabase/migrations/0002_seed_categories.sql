-- =============================================================================
-- MBLS seed data: service categories (idempotent)
-- =============================================================================
insert into public.service_categories
  (slug, name_en, name_bn, description_en, description_bn, icon, base_price, sort_order, is_active)
values
  ('plumbing', 'Plumbing', 'প্লাম্বিং',
   'Leaking taps, blocked drains, pipe replacement and water pump repair.',
   'কল ছিদ্র, ড্রেন ব্লক, পাইপ পরিবর্তন এবং ওয়াটার পাম্প মেরামত।', '🔧', 600, 10, true),
  ('electrical', 'Electrical', 'ইলেকট্রিক',
   'Wiring, switch and socket repair, lighting and circuit breaker work.',
   'ওয়্যারিং, সুইচ ও সকেট মেরামত, লাইটিং এবং সার্কিট ব্রেকার কাজ।', '💡', 700, 20, true),
  ('ac-repair', 'AC & Refrigeration', 'এসি ও রেফ্রিজারেশন',
   'AC servicing, gas refill, installation and refrigerator repair.',
   'এসি সার্ভিসিং, গ্যাস রিফিল, ইনস্টলেশন ও ফ্রিজ মেরামত।', '❄️', 1500, 30, true),
  ('cleaning', 'Home Cleaning', 'হোম ক্লিনিং',
   'Deep cleaning for apartments, kitchens, bathrooms and offices.',
   'অ্যাপার্টমেন্ট, রান্নাঘর, বাথরুম ও অফিসের ডিপ ক্লিনিং।', '🧹', 1200, 40, true),
  ('painting', 'Painting', 'পেইন্টিং',
   'Interior and exterior painting, putty, and wall texture finishing.',
   'ভেতর ও বাইরের রঙ, পুটি এবং ওয়াল টেক্সচার ফিনিশিং।', '🎨', 2500, 50, true),
  ('carpentry', 'Carpentry', 'কাঠমিস্ত্রি',
   'Furniture assembly, door and window repair, custom woodwork.',
   'ফার্নিচার অ্যাসেম্বলি, দরজা-জানালা মেরামত, কাস্টম কাঠের কাজ।', '🪚', 900, 60, true),
  ('appliance-repair', 'Appliance Repair', 'অ্যাপ্লায়েন্স মেরামত',
   'Washing machine, oven, microwave and geyser repair.',
   'ওয়াশিং মেশিন, ওভেন, মাইক্রোওয়েভ ও গিজার মেরামত।', '🔌', 800, 70, true),
  ('pest-control', 'Pest Control', 'পেস্ট কন্ট্রোল',
   'Safe treatment for cockroaches, termites, mosquitoes and rodents.',
   'তেলাপোকা, উইপোকা, মশা ও ইঁদুরের নিরাপদ প্রতিকার।', '🐜', 1800, 80, true),
  ('shifting', 'Home Shifting', 'শিফটিং সার্ভিস',
   'Packing, loading and moving with careful handling of fragile items.',
   'প্যাকিং, লোডিং ও ভঙ্গুর জিনিসের যত্নসহ পরিবহন।', '🚚', 3500, 90, true),
  ('cctv-security', 'CCTV & Security', 'সিসিটিভি ও সিকিউরিটি',
   'CCTV installation, DVR setup and smart lock configuration.',
   'সিসিটিভি ইনস্টলেশন, ডিভিআর সেটআপ ও স্মার্ট লক কনফিগারেশন।', '📹', 2000, 100, true)
on conflict (slug) do update
  set name_en = excluded.name_en,
      name_bn = excluded.name_bn,
      description_en = excluded.description_en,
      description_bn = excluded.description_bn,
      icon = excluded.icon,
      base_price = excluded.base_price,
      sort_order = excluded.sort_order,
      is_active = excluded.is_active;
