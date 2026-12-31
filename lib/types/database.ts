
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "bookings": {
                  Row: {
                    "anonymized_at": string | null,"booking_date": string,"cancel_token": string,"created_at": string,"end_time": string,"guest_email": string | null,"guest_name": string,"guest_phone": string | null,"id": string,"notes": string | null,"party_size": number,"preferred_zone": Database["public"]['Enums']["table_zone"] | null,"start_time": string,"status": Database["public"]['Enums']["booking_status"],"table_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "anonymized_at"?: string | null,"booking_date": string,"cancel_token"?: string,"created_at"?: string,"end_time": string,"guest_email"?: string | null,"guest_name": string,"guest_phone"?: string | null,"id"?: string,"notes"?: string | null,"party_size": number,"preferred_zone"?: Database["public"]['Enums']["table_zone"] | null,"start_time": string,"status"?: Database["public"]['Enums']["booking_status"],"table_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "anonymized_at"?: string | null,"booking_date"?: string,"cancel_token"?: string,"created_at"?: string,"end_time"?: string,"guest_email"?: string | null,"guest_name"?: string,"guest_phone"?: string | null,"id"?: string,"notes"?: string | null,"party_size"?: number,"preferred_zone"?: Database["public"]['Enums']["table_zone"] | null,"start_time"?: string,"status"?: Database["public"]['Enums']["booking_status"],"table_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bookings_table_id_fkey"
      columns: ["table_id"]
isOneToOne: false
      referencedRelation: "tables"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory_counts": {
                  Row: {
                    "count_date": string,"counted_bottles": number,"counted_by": string | null,"counted_open_cl": number,"created_at": string,"expected_bottles": number,"expected_open_cl": number,"id": string,"variance_value_ex_vat": number | null,"wine_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "count_date": string,"counted_bottles": number,"counted_by"?: string | null,"counted_open_cl": number,"created_at"?: string,"expected_bottles": number,"expected_open_cl": number,"id"?: string,"variance_value_ex_vat"?: number | null,"wine_id": string
                  }
                  Update: {
                    "count_date"?: string,"counted_bottles"?: number,"counted_by"?: string | null,"counted_open_cl"?: number,"created_at"?: string,"expected_bottles"?: number,"expected_open_cl"?: number,"id"?: string,"variance_value_ex_vat"?: number | null,"wine_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_counts_wine_id_fkey"
      columns: ["wine_id"]
isOneToOne: false
      referencedRelation: "v_low_stock"
      referencedColumns: ["wine_id"]
    },{
      foreignKeyName: "inventory_counts_wine_id_fkey"
      columns: ["wine_id"]
isOneToOne: false
      referencedRelation: "v_price_targets"
      referencedColumns: ["wine_id"]
    },{
      foreignKeyName: "inventory_counts_wine_id_fkey"
      columns: ["wine_id"]
isOneToOne: false
      referencedRelation: "v_sales_last_30d"
      referencedColumns: ["wine_id"]
    },{
      foreignKeyName: "inventory_counts_wine_id_fkey"
      columns: ["wine_id"]
isOneToOne: false
      referencedRelation: "v_spoilage_30d"
      referencedColumns: ["wine_id"]
    },{
      foreignKeyName: "inventory_counts_wine_id_fkey"
      columns: ["wine_id"]
isOneToOne: false
      referencedRelation: "v_wine_margins"
      referencedColumns: ["wine_id"]
    },{
      foreignKeyName: "inventory_counts_wine_id_fkey"
      columns: ["wine_id"]
isOneToOne: false
      referencedRelation: "wines"
      referencedColumns: ["id"]
    }
                  ]
                },"inventory_movements": {
                  Row: {
                    "bottles_opened": number,"created_at": string,"created_by": string | null,"external_ref": string | null,"id": string,"movement_type": Database["public"]['Enums']["movement_type"],"note": string | null,"quantity_cl": number,"refers_to": string | null,"unit_price_inc_vat": number | null,"wine_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bottles_opened"?: number,"created_at"?: string,"created_by"?: string | null,"external_ref"?: string | null,"id"?: string,"movement_type": Database["public"]['Enums']["movement_type"],"note"?: string | null,"quantity_cl": number,"refers_to"?: string | null,"unit_price_inc_vat"?: number | null,"wine_id": string
                  }
                  Update: {
                    "bottles_opened"?: number,"created_at"?: string,"created_by"?: string | null,"external_ref"?: string | null,"id"?: string,"movement_type"?: Database["public"]['Enums']["movement_type"],"note"?: string | null,"quantity_cl"?: number,"refers_to"?: string | null,"unit_price_inc_vat"?: number | null,"wine_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_movements_refers_to_fkey"
      columns: ["refers_to"]
isOneToOne: false
      referencedRelation: "inventory_movements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_movements_refers_to_fkey"
      columns: ["refers_to"]
isOneToOne: false
      referencedRelation: "v_margin_lines"
      referencedColumns: ["movement_id"]
    },{
      foreignKeyName: "inventory_movements_wine_id_fkey"
      columns: ["wine_id"]
isOneToOne: false
      referencedRelation: "v_low_stock"
      referencedColumns: ["wine_id"]
    },{
      foreignKeyName: "inventory_movements_wine_id_fkey"
      columns: ["wine_id"]
isOneToOne: false
      referencedRelation: "v_price_targets"
      referencedColumns: ["wine_id"]
    },{
      foreignKeyName: "inventory_movements_wine_id_fkey"
      columns: ["wine_id"]
isOneToOne: false
      referencedRelation: "v_sales_last_30d"
      referencedColumns: ["wine_id"]
    },{
      foreignKeyName: "inventory_movements_wine_id_fkey"
      columns: ["wine_id"]
isOneToOne: false
      referencedRelation: "v_spoilage_30d"
      referencedColumns: ["wine_id"]
    },{
      foreignKeyName: "inventory_movements_wine_id_fkey"
      columns: ["wine_id"]
isOneToOne: false
      referencedRelation: "v_wine_margins"
      referencedColumns: ["wine_id"]
    },{
      foreignKeyName: "inventory_movements_wine_id_fkey"
      columns: ["wine_id"]
isOneToOne: false
      referencedRelation: "wines"
      referencedColumns: ["id"]
    }
                  ]
                },"movement_costs": {
                  Row: {
                    "cost_per_cl_ex_vat": number,"movement_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cost_per_cl_ex_vat": number,"movement_id": string
                  }
                  Update: {
                    "cost_per_cl_ex_vat"?: number,"movement_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "movement_costs_movement_id_fkey"
      columns: ["movement_id"]
isOneToOne: true
      referencedRelation: "inventory_movements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movement_costs_movement_id_fkey"
      columns: ["movement_id"]
isOneToOne: true
      referencedRelation: "v_margin_lines"
      referencedColumns: ["movement_id"]
    }
                  ]
                },"pos_unmatched_events": {
                  Row: {
                    "external_ref": string | null,"id": string,"payload": Json | null,"reason": string,"received_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "external_ref"?: string | null,"id"?: string,"payload"?: Json | null,"reason": string,"received_at"?: string
                  }
                  Update: {
                    "external_ref"?: string | null,"id"?: string,"payload"?: Json | null,"reason"?: string,"received_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"staff_profiles": {
                  Row: {
                    "created_at": string,"display_name": string,"is_active": boolean,"role": Database["public"]['Enums']["app_role"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name": string,"is_active"?: boolean,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string,"is_active"?: boolean,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"tables": {
                  Row: {
                    "bookable_online": boolean,"capacity": number,"created_at": string,"id": string,"is_active": boolean,"name": string,"sort_order": number,"updated_at": string,"zone": Database["public"]['Enums']["table_zone"]
                  }
                  ComputedFields: never
                  Insert: {
                    "bookable_online"?: boolean,"capacity": number,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"sort_order"?: number,"updated_at"?: string,"zone": Database["public"]['Enums']["table_zone"]
                  }
                  Update: {
                    "bookable_online"?: boolean,"capacity"?: number,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"sort_order"?: number,"updated_at"?: string,"zone"?: Database["public"]['Enums']["table_zone"]
                  }
                  Relationships: [
                    
                  ]
                },"venue_settings": {
                  Row: {
                    "booking_horizon_days": number,"booking_retention_days": number,"closing_time": string,"id": number,"last_booking_time": string,"low_stock_threshold_bottles": number,"max_party_size": number,"open_weekdays": (number)[],"opening_time": string,"outdoor_season_end": string | null,"outdoor_season_start": string | null,"sitting_minutes": number,"slot_minutes": number,"target_margin": number,"timezone": string,"updated_at": string,"vat_rate": number
                  }
                  ComputedFields: never
                  Insert: {
                    "booking_horizon_days"?: number,"booking_retention_days"?: number,"closing_time"?: string,"id"?: number,"last_booking_time"?: string,"low_stock_threshold_bottles"?: number,"max_party_size"?: number,"open_weekdays"?: (number)[],"opening_time"?: string,"outdoor_season_end"?: string | null,"outdoor_season_start"?: string | null,"sitting_minutes"?: number,"slot_minutes"?: number,"target_margin"?: number,"timezone"?: string,"updated_at"?: string,"vat_rate"?: number
                  }
                  Update: {
                    "booking_horizon_days"?: number,"booking_retention_days"?: number,"closing_time"?: string,"id"?: number,"last_booking_time"?: string,"low_stock_threshold_bottles"?: number,"max_party_size"?: number,"open_weekdays"?: (number)[],"opening_time"?: string,"outdoor_season_end"?: string | null,"outdoor_season_start"?: string | null,"sitting_minutes"?: number,"slot_minutes"?: number,"target_margin"?: number,"timezone"?: string,"updated_at"?: string,"vat_rate"?: number
                  }
                  Relationships: [
                    
                  ]
                },"wine_costs": {
                  Row: {
                    "purchase_price_ex_vat": number,"updated_at": string,"wine_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "purchase_price_ex_vat": number,"updated_at"?: string,"wine_id": string
                  }
                  Update: {
                    "purchase_price_ex_vat"?: number,"updated_at"?: string,"wine_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wine_costs_wine_id_fkey"
      columns: ["wine_id"]
isOneToOne: true
      referencedRelation: "v_low_stock"
      referencedColumns: ["wine_id"]
    },{
      foreignKeyName: "wine_costs_wine_id_fkey"
      columns: ["wine_id"]
isOneToOne: true
      referencedRelation: "v_price_targets"
      referencedColumns: ["wine_id"]
    },{
      foreignKeyName: "wine_costs_wine_id_fkey"
      columns: ["wine_id"]
isOneToOne: true
      referencedRelation: "v_sales_last_30d"
      referencedColumns: ["wine_id"]
    },{
      foreignKeyName: "wine_costs_wine_id_fkey"
      columns: ["wine_id"]
isOneToOne: true
      referencedRelation: "v_spoilage_30d"
      referencedColumns: ["wine_id"]
    },{
      foreignKeyName: "wine_costs_wine_id_fkey"
      columns: ["wine_id"]
isOneToOne: true
      referencedRelation: "v_wine_margins"
      referencedColumns: ["wine_id"]
    },{
      foreignKeyName: "wine_costs_wine_id_fkey"
      columns: ["wine_id"]
isOneToOne: true
      referencedRelation: "wines"
      referencedColumns: ["id"]
    }
                  ]
                },"wines": {
                  Row: {
                    "acidity": number | null,"body": number | null,"bottle_price_inc_vat": number,"bottle_size_cl": number,"country": string | null,"created_at": string,"food_pairings": string | null,"glass_price_inc_vat": number | null,"grapes": (string)[],"id": string,"is_active": boolean,"is_by_the_glass": boolean,"is_sold_out": boolean | null,"name": string,"pos_sku": string,"producer": string | null,"region": string | null,"stock_bottles_sealed": number,"stock_open_cl": number,"style": Database["public"]['Enums']["wine_style"],"sweetness": number | null,"tasting_notes": string | null,"updated_at": string,"vintage": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "acidity"?: number | null,"body"?: number | null,"bottle_price_inc_vat": number,"bottle_size_cl"?: number,"country"?: string | null,"created_at"?: string,"food_pairings"?: string | null,"glass_price_inc_vat"?: number | null,"grapes"?: (string)[],"id"?: string,"is_active"?: boolean,"is_by_the_glass"?: boolean,"is_sold_out"?: never,"name": string,"pos_sku": string,"producer"?: string | null,"region"?: string | null,"stock_bottles_sealed"?: number,"stock_open_cl"?: number,"style": Database["public"]['Enums']["wine_style"],"sweetness"?: number | null,"tasting_notes"?: string | null,"updated_at"?: string,"vintage"?: number | null
                  }
                  Update: {
                    "acidity"?: number | null,"body"?: number | null,"bottle_price_inc_vat"?: number,"bottle_size_cl"?: number,"country"?: string | null,"created_at"?: string,"food_pairings"?: string | null,"glass_price_inc_vat"?: number | null,"grapes"?: (string)[],"id"?: string,"is_active"?: boolean,"is_by_the_glass"?: boolean,"is_sold_out"?: never,"name"?: string,"pos_sku"?: string,"producer"?: string | null,"region"?: string | null,"stock_bottles_sealed"?: number,"stock_open_cl"?: number,"style"?: Database["public"]['Enums']["wine_style"],"sweetness"?: number | null,"tasting_notes"?: string | null,"updated_at"?: string,"vintage"?: number | null
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "v_low_stock": {
                  Row: {
                    "is_sold_out": boolean | null,"name": string,"pos_sku": string,"stock_bottles_sealed": number,"stock_open_cl": number,"wine_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"v_margin_lines": {
                  Row: {
                    "cl_out": number | null,"cogs_ex_vat": number | null,"created_at": string,"is_unpriced": boolean | null,"local_date": string | null,"loss_cost_ex_vat": number | null,"movement_id": string,"movement_type": Database["public"]['Enums']["movement_type"],"revenue_ex_vat": number | null,"sale_type": Database["public"]['Enums']["movement_type"] | null,"wine_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "inventory_movements_wine_id_fkey"
      columns: ["wine_id"]
isOneToOne: false
      referencedRelation: "v_low_stock"
      referencedColumns: ["wine_id"]
    },{
      foreignKeyName: "inventory_movements_wine_id_fkey"
      columns: ["wine_id"]
isOneToOne: false
      referencedRelation: "v_price_targets"
      referencedColumns: ["wine_id"]
    },{
      foreignKeyName: "inventory_movements_wine_id_fkey"
      columns: ["wine_id"]
isOneToOne: false
      referencedRelation: "v_sales_last_30d"
      referencedColumns: ["wine_id"]
    },{
      foreignKeyName: "inventory_movements_wine_id_fkey"
      columns: ["wine_id"]
isOneToOne: false
      referencedRelation: "v_spoilage_30d"
      referencedColumns: ["wine_id"]
    },{
      foreignKeyName: "inventory_movements_wine_id_fkey"
      columns: ["wine_id"]
isOneToOne: false
      referencedRelation: "v_wine_margins"
      referencedColumns: ["wine_id"]
    },{
      foreignKeyName: "inventory_movements_wine_id_fkey"
      columns: ["wine_id"]
isOneToOne: false
      referencedRelation: "wines"
      referencedColumns: ["id"]
    }
                  ]
                },"v_price_targets": {
                  Row: {
                    "bottle_margin": number | null,"bottle_price_for_target": number | null,"bottle_price_inc_vat": number,"glass_margin": number | null,"glass_price_for_target": number | null,"glass_price_inc_vat": number | null,"is_active": boolean,"is_by_the_glass": boolean,"name": string,"pos_sku": string,"producer": string | null,"purchase_price_ex_vat": number | null,"style": Database["public"]['Enums']["wine_style"],"target_margin": number,"wine_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"v_sales_last_30d": {
                  Row: {
                    "bottles_sold": number,"glass_sales": number,"name": string,"net_cl_sold": number,"pos_sku": string,"revenue_inc_vat": number,"wine_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"v_spoilage_30d": {
                  Row: {
                    "name": string,"pos_sku": string,"spoiled_cl": number | null,"spoiled_value_ex_vat": number | null,"wine_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"v_wine_margins": {
                  Row: {
                    "bottle_below_target": boolean | null,"bottle_margin": number | null,"bottle_price_ex_vat": number | null,"glass_margin": number | null,"glass_price_ex_vat": number | null,"name": string,"pos_sku": string,"purchase_price_ex_vat": number,"style": Database["public"]['Enums']["wine_style"],"target_margin": number,"wine_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "anonymize_old_bookings":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"available_slots":
{ Args: { "p_date": string,"p_party_size": number,"p_zone"?: Database["public"]['Enums']["table_zone"] }; Returns: {
              "available": boolean,"start_time": string
            }[]
                           },
"booking_result":
{ Args: { "p_id": string }; Returns: Json
                           },
"cancel_booking_by_token":
{ Args: { "p_token": string }; Returns: boolean
                           },
"create_booking":
{ Args: { "p_date": string,"p_guest_email": string,"p_guest_name": string,"p_guest_phone": string,"p_notes"?: string,"p_party_size": number,"p_preferred_zone"?: Database["public"]['Enums']["table_zone"],"p_start_time": string }; Returns: Json
                           },
"get_booking_by_token":
{ Args: { "p_token": string }; Returns: Json
                           },
"import_wines":
{ Args: { "p_rows": Json }; Returns: Json
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_service_role":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_staff":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"lock_wine":
{ Args: { "p_wine_id": string }; Returns: {
              "acidity": number | null,
"body": number | null,
"bottle_price_inc_vat": number,
"bottle_size_cl": number,
"country": string | null,
"created_at": string,
"food_pairings": string | null,
"glass_price_inc_vat": number | null,
"grapes": (string)[],
"id": string,
"is_active": boolean,
"is_by_the_glass": boolean,
"is_sold_out": boolean | null,
"name": string,
"pos_sku": string,
"producer": string | null,
"region": string | null,
"stock_bottles_sealed": number,
"stock_open_cl": number,
"style": Database["public"]['Enums']["wine_style"],
"sweetness": number | null,
"tasting_notes": string | null,
"updated_at": string,
"vintage": number | null
            }
                          SetofOptions: {
        from: "*"
        to: "wines"
        isOneToOne: true
        isSetofReturn: false
      } },
"margin_overview":
{ Args: { "p_from": string,"p_to": string }; Returns: Json
                           },
"margin_summary":
{ Args: { "p_from": string,"p_to": string }; Returns: Json
                           },
"pick_table":
{ Args: { "p_date": string,"p_end": string,"p_online_only": boolean,"p_party_size": number,"p_preferred_zone": Database["public"]['Enums']["table_zone"],"p_start": string }; Returns: string
                           },
"record_bottle_sale":
{ Args: { "p_external_ref"?: string,"p_quantity"?: number,"p_unit_price"?: number,"p_wine_id": string }; Returns: Json
                           },
"record_delivery":
{ Args: { "p_note"?: string,"p_rows": Json }; Returns: number
                           },
"record_glass_sale":
{ Args: { "p_external_ref"?: string,"p_quantity_cl"?: number,"p_unit_price"?: number,"p_wine_id": string }; Returns: Json
                           },
"record_pos_refund":
{ Args: { "p_external_ref": string,"p_original_external_ref": string,"p_quantity"?: number }; Returns: Json
                           },
"record_stock_movement":
{ Args: { "p_bottles"?: number,"p_cl"?: number,"p_note"?: string,"p_type": Database["public"]['Enums']["movement_type"],"p_wine_id": string }; Returns: Json
                           },
"require_staff_or_service":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"staff_create_booking":
{ Args: { "p_date": string,"p_end_time"?: string,"p_guest_email"?: string,"p_guest_name": string,"p_guest_phone"?: string,"p_notes"?: string,"p_party_size": number,"p_start_time": string,"p_status"?: Database["public"]['Enums']["booking_status"],"p_table_id"?: string }; Returns: Json
                           },
"stock_result":
{ Args: { "p_duplicate": boolean,"p_movement_id": string,"p_wine_id": string }; Returns: Json
                           },
"submit_inventory_count":
{ Args: { "p_count_date": string,"p_rows": Json }; Returns: number
                           }
          }
          Enums: {
            "app_role": "admin"|"staff","booking_status": "confirmed"|"waitlist"|"seated"|"cancelled"|"no_show","movement_type": "pos_sale_bottle"|"pos_sale_glass"|"pos_refund"|"restock"|"spoilage"|"staff_tasting"|"manual_adjustment","table_zone": "indoor"|"outdoor","wine_style": "red"|"white"|"sparkling"|"orange"|"rose"|"sweet"|"non_alcoholic"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "app_role": ["admin", "staff"],"booking_status": ["confirmed", "waitlist", "seated", "cancelled", "no_show"],"movement_type": ["pos_sale_bottle", "pos_sale_glass", "pos_refund", "restock", "spoilage", "staff_tasting", "manual_adjustment"],"table_zone": ["indoor", "outdoor"],"wine_style": ["red", "white", "sparkling", "orange", "rose", "sweet", "non_alcoholic"]
          }
        }
} as const
