export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      app_users: {
        Row: {
          all_sites: boolean
          code: string | null
          created_at: string
          email: string
          id: string
          is_active: boolean
          name_th: string
        }
        Insert: {
          all_sites?: boolean
          code?: string | null
          created_at?: string
          email: string
          id: string
          is_active?: boolean
          name_th: string
        }
        Update: {
          all_sites?: boolean
          code?: string | null
          created_at?: string
          email?: string
          id?: string
          is_active?: boolean
          name_th?: string
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          after: Json | null
          at: string
          before: Json | null
          entity: string
          entity_id: string | null
          id: number
          reason: string | null
          site_id: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          after?: Json | null
          at?: string
          before?: Json | null
          entity: string
          entity_id?: string | null
          id?: never
          reason?: string | null
          site_id?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          after?: Json | null
          at?: string
          before?: Json | null
          entity?: string
          entity_id?: string | null
          id?: never
          reason?: string | null
          site_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_log_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      command_log: {
        Row: {
          actor_id: string | null
          command: string
          completed_at: string | null
          created_at: string
          id: number
          idempotency_key: string
          request: Json | null
          result: Json | null
          site_id: string | null
        }
        Insert: {
          actor_id?: string | null
          command: string
          completed_at?: string | null
          created_at?: string
          id?: never
          idempotency_key: string
          request?: Json | null
          result?: Json | null
          site_id?: string | null
        }
        Update: {
          actor_id?: string | null
          command?: string
          completed_at?: string | null
          created_at?: string
          id?: never
          idempotency_key?: string
          request?: Json | null
          result?: Json | null
          site_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "command_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "command_log_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      item_units: {
        Row: {
          created_at: string
          id: string
          item_id: string
          to_base: number
          unit: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          to_base: number
          unit: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          to_base?: number
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "item_units_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      items: {
        Row: {
          base_unit: Database["public"]["Enums"]["base_unit"]
          category: string
          code: string
          created_at: string
          id: string
          is_active: boolean
          lot_policy: Database["public"]["Enums"]["lot_policy"]
          name_th: string
          reorder_point_branch: number
          reorder_point_central: number
          shelf_life_days: number
          storage: Database["public"]["Enums"]["storage_type"]
          updated_at: string
        }
        Insert: {
          base_unit: Database["public"]["Enums"]["base_unit"]
          category: string
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          lot_policy: Database["public"]["Enums"]["lot_policy"]
          name_th: string
          reorder_point_branch?: number
          reorder_point_central?: number
          shelf_life_days: number
          storage: Database["public"]["Enums"]["storage_type"]
          updated_at?: string
        }
        Update: {
          base_unit?: Database["public"]["Enums"]["base_unit"]
          category?: string
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          lot_policy?: Database["public"]["Enums"]["lot_policy"]
          name_th?: string
          reorder_point_branch?: number
          reorder_point_central?: number
          shelf_life_days?: number
          storage?: Database["public"]["Enums"]["storage_type"]
          updated_at?: string
        }
        Relationships: []
      }
      locations: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          name_th: string
          site_id: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          name_th: string
          site_id: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name_th?: string
          site_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "locations_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      lots: {
        Row: {
          code: string
          created_at: string
          expires_on: string
          id: string
          item_id: string
          location_id: string
          qty_on_hand: number
          qty_reserved: number
          received_at: string
          site_id: string
          source_id: string
          source_type: string
          unit_cost_thb: number
        }
        Insert: {
          code: string
          created_at?: string
          expires_on: string
          id?: string
          item_id: string
          location_id: string
          qty_on_hand?: number
          qty_reserved?: number
          received_at: string
          site_id: string
          source_id: string
          source_type: string
          unit_cost_thb: number
        }
        Update: {
          code?: string
          created_at?: string
          expires_on?: string
          id?: string
          item_id?: string
          location_id?: string
          qty_on_hand?: number
          qty_reserved?: number
          received_at?: string
          site_id?: string
          source_id?: string
          source_type?: string
          unit_cost_thb?: number
        }
        Relationships: [
          {
            foreignKeyName: "lots_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lots_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lots_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      pos_menus: {
        Row: {
          created_at: string
          id: string
          name_th: string
          pos_menu_code: string
          price_thb: number | null
          recipe_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name_th: string
          pos_menu_code: string
          price_thb?: number | null
          recipe_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name_th?: string
          pos_menu_code?: string
          price_thb?: number | null
          recipe_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pos_menus_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_order_lines: {
        Row: {
          amount_thb: number | null
          id: string
          item_id: string
          line_no: number
          note: string | null
          po_id: string
          purchase_unit: string
          qty: number
          qty_base: number
          unit_price_thb: number
          unit_to_base: number
        }
        Insert: {
          amount_thb?: number | null
          id?: string
          item_id: string
          line_no: number
          note?: string | null
          po_id: string
          purchase_unit: string
          qty: number
          qty_base: number
          unit_price_thb: number
          unit_to_base: number
        }
        Update: {
          amount_thb?: number | null
          id?: string
          item_id?: string
          line_no?: number
          note?: string | null
          po_id?: string
          purchase_unit?: string
          qty?: number
          qty_base?: number
          unit_price_thb?: number
          unit_to_base?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_lines_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_lines_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          approval_note: string | null
          approved_at: string | null
          approved_by: string | null
          code: string
          created_at: string
          created_by: string
          expected_on: string | null
          id: string
          reason: string
          rejected_at: string | null
          rejected_by: string | null
          rejection_reason: string | null
          sent_at: string | null
          sent_by: string | null
          site_id: string
          status: Database["public"]["Enums"]["po_status"]
          submitted_at: string | null
          submitted_by: string | null
          supplier_id: string
          updated_at: string
          updated_by: string
        }
        Insert: {
          approval_note?: string | null
          approved_at?: string | null
          approved_by?: string | null
          code: string
          created_at?: string
          created_by: string
          expected_on?: string | null
          id?: string
          reason: string
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          sent_at?: string | null
          sent_by?: string | null
          site_id: string
          status?: Database["public"]["Enums"]["po_status"]
          submitted_at?: string | null
          submitted_by?: string | null
          supplier_id: string
          updated_at?: string
          updated_by: string
        }
        Update: {
          approval_note?: string | null
          approved_at?: string | null
          approved_by?: string | null
          code?: string
          created_at?: string
          created_by?: string
          expected_on?: string | null
          id?: string
          reason?: string
          rejected_at?: string | null
          rejected_by?: string | null
          rejection_reason?: string | null
          sent_at?: string | null
          sent_by?: string | null
          site_id?: string
          status?: Database["public"]["Enums"]["po_status"]
          submitted_at?: string | null
          submitted_by?: string | null
          supplier_id?: string
          updated_at?: string
          updated_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_rejected_by_fkey"
            columns: ["rejected_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_sent_by_fkey"
            columns: ["sent_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
        ]
      }
      purchasing_settings: {
        Row: {
          allow_branch_po: boolean
          id: boolean
          separation_of_duties: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          allow_branch_po?: boolean
          id?: boolean
          separation_of_duties?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          allow_branch_po?: boolean
          id?: boolean
          separation_of_duties?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "purchasing_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
        ]
      }
      recipe_ingredients: {
        Row: {
          entered_qty: number
          entered_unit: string
          id: string
          item_id: string
          qty: number
          recipe_version_id: string
        }
        Insert: {
          entered_qty: number
          entered_unit: string
          id?: string
          item_id: string
          qty: number
          recipe_version_id: string
        }
        Update: {
          entered_qty?: number
          entered_unit?: string
          id?: string
          item_id?: string
          qty?: number
          recipe_version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recipe_ingredients_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipe_ingredients_recipe_version_id_fkey"
            columns: ["recipe_version_id"]
            isOneToOne: false
            referencedRelation: "recipe_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      recipe_option_adjustments: {
        Row: {
          entered_qty: number | null
          entered_unit: string | null
          id: string
          item_id: string
          position: number
          qty: number | null
          recipe_option_id: string
          replace_item_id: string | null
          type: Database["public"]["Enums"]["recipe_adjustment_type"]
        }
        Insert: {
          entered_qty?: number | null
          entered_unit?: string | null
          id?: string
          item_id: string
          position: number
          qty?: number | null
          recipe_option_id: string
          replace_item_id?: string | null
          type: Database["public"]["Enums"]["recipe_adjustment_type"]
        }
        Update: {
          entered_qty?: number | null
          entered_unit?: string | null
          id?: string
          item_id?: string
          position?: number
          qty?: number | null
          recipe_option_id?: string
          replace_item_id?: string | null
          type?: Database["public"]["Enums"]["recipe_adjustment_type"]
        }
        Relationships: [
          {
            foreignKeyName: "recipe_option_adjustments_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipe_option_adjustments_recipe_option_id_fkey"
            columns: ["recipe_option_id"]
            isOneToOne: false
            referencedRelation: "recipe_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipe_option_adjustments_replace_item_id_fkey"
            columns: ["replace_item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
        ]
      }
      recipe_options: {
        Row: {
          created_at: string
          id: string
          name_th: string
          pos_option_code: string
          price_thb: number
          recipe_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name_th: string
          pos_option_code: string
          price_thb?: number
          recipe_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name_th?: string
          pos_option_code?: string
          price_thb?: number
          recipe_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recipe_options_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      recipe_versions: {
        Row: {
          change_reason: string | null
          created_at: string
          created_by: string | null
          effective_from: string
          id: string
          recipe_id: string
          version: number
        }
        Insert: {
          change_reason?: string | null
          created_at?: string
          created_by?: string | null
          effective_from: string
          id?: string
          recipe_id: string
          version: number
        }
        Update: {
          change_reason?: string | null
          created_at?: string
          created_by?: string | null
          effective_from?: string
          id?: string
          recipe_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "recipe_versions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipe_versions_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      recipes: {
        Row: {
          code: string
          created_at: string
          id: string
          name_th: string
          updated_at: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          name_th: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          name_th?: string
          updated_at?: string
        }
        Relationships: []
      }
      sites: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          is_pilot: boolean
          name_th: string
          timezone: string
          type: Database["public"]["Enums"]["site_type"]
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_pilot?: boolean
          name_th: string
          timezone?: string
          type: Database["public"]["Enums"]["site_type"]
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_pilot?: boolean
          name_th?: string
          timezone?: string
          type?: Database["public"]["Enums"]["site_type"]
        }
        Relationships: []
      }
      stock_movements: {
        Row: {
          actor_id: string | null
          created_at: string
          id: number
          item_id: string
          location_id: string
          lot_id: string
          movement_type: Database["public"]["Enums"]["movement_type"]
          note: string | null
          occurred_at: string
          qty: number
          reverses_id: number | null
          site_id: string
          source_id: string
          source_type: string
          system_actor: string | null
          unit_cost_thb: number
          value_thb: number | null
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: never
          item_id: string
          location_id: string
          lot_id: string
          movement_type: Database["public"]["Enums"]["movement_type"]
          note?: string | null
          occurred_at: string
          qty: number
          reverses_id?: number | null
          site_id: string
          source_id: string
          source_type: string
          system_actor?: string | null
          unit_cost_thb: number
          value_thb?: number | null
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: never
          item_id?: string
          location_id?: string
          lot_id?: string
          movement_type?: Database["public"]["Enums"]["movement_type"]
          note?: string | null
          occurred_at?: string
          qty?: number
          reverses_id?: number | null
          site_id?: string
          source_id?: string
          source_type?: string
          system_actor?: string | null
          unit_cost_thb?: number
          value_thb?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lot_balances"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "stock_movements_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_reverses_id_fkey"
            columns: ["reverses_id"]
            isOneToOne: false
            referencedRelation: "stock_movement_history"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_reverses_id_fkey"
            columns: ["reverses_id"]
            isOneToOne: false
            referencedRelation: "stock_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_settings: {
        Row: {
          id: boolean
          near_expiry_days: number
          updated_at: string
        }
        Insert: {
          id?: boolean
          near_expiry_days?: number
          updated_at?: string
        }
        Update: {
          id?: boolean
          near_expiry_days?: number
          updated_at?: string
        }
        Relationships: []
      }
      supplier_prices: {
        Row: {
          created_at: string
          id: string
          item_id: string
          min_order_qty: number
          price_thb: number
          purchase_unit: string
          supplier_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          item_id: string
          min_order_qty?: number
          price_thb: number
          purchase_unit: string
          supplier_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          item_id?: string
          min_order_qty?: number
          price_thb?: number
          purchase_unit?: string
          supplier_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_prices_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_prices_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          code: string
          contact: string | null
          created_at: string
          id: string
          is_active: boolean
          lead_time_days: number
          name_th: string
          updated_at: string
        }
        Insert: {
          code: string
          contact?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          lead_time_days?: number
          name_th: string
          updated_at?: string
        }
        Update: {
          code?: string
          contact?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          lead_time_days?: number
          name_th?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_sites: {
        Row: {
          site_id: string
          user_id: string
        }
        Insert: {
          site_id: string
          user_id: string
        }
        Update: {
          site_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_sites_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_sites_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
        ]
      }
      waste_records: {
        Row: {
          business_date: string
          code: string
          created_at: string
          entered_qty: number | null
          entered_unit: string | null
          evidence: string | null
          id: string
          item_id: string
          location_id: string
          lot_id: string
          movement_id: number
          qty: number
          reason: string
          recorded_at: string
          recorded_by: string | null
          site_id: string
          source_id: string | null
          source_type: string
          system_actor: string | null
          unit_cost_thb: number
          value_thb: number | null
          waste_type: Database["public"]["Enums"]["waste_type"]
        }
        Insert: {
          business_date: string
          code: string
          created_at?: string
          entered_qty?: number | null
          entered_unit?: string | null
          evidence?: string | null
          id?: string
          item_id: string
          location_id: string
          lot_id: string
          movement_id: number
          qty: number
          reason: string
          recorded_at: string
          recorded_by?: string | null
          site_id: string
          source_id?: string | null
          source_type?: string
          system_actor?: string | null
          unit_cost_thb: number
          value_thb?: number | null
          waste_type: Database["public"]["Enums"]["waste_type"]
        }
        Update: {
          business_date?: string
          code?: string
          created_at?: string
          entered_qty?: number | null
          entered_unit?: string | null
          evidence?: string | null
          id?: string
          item_id?: string
          location_id?: string
          lot_id?: string
          movement_id?: number
          qty?: number
          reason?: string
          recorded_at?: string
          recorded_by?: string | null
          site_id?: string
          source_id?: string | null
          source_type?: string
          system_actor?: string | null
          unit_cost_thb?: number
          value_thb?: number | null
          waste_type?: Database["public"]["Enums"]["waste_type"]
        }
        Relationships: [
          {
            foreignKeyName: "waste_records_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waste_records_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waste_records_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lot_balances"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "waste_records_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waste_records_movement_id_fkey"
            columns: ["movement_id"]
            isOneToOne: true
            referencedRelation: "stock_movement_history"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waste_records_movement_id_fkey"
            columns: ["movement_id"]
            isOneToOne: true
            referencedRelation: "stock_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waste_records_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waste_records_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      location_stock_balances: {
        Row: {
          available_qty: number | null
          base_unit: Database["public"]["Enums"]["base_unit"] | null
          category: string | null
          item_code: string | null
          item_id: string | null
          item_name_th: string | null
          location_code: string | null
          location_id: string | null
          location_name_th: string | null
          lot_count: number | null
          on_hand_qty: number | null
          reserved_qty: number | null
          site_code: string | null
          site_id: string | null
          usable_qty: number | null
          value_thb: number | null
        }
        Relationships: [
          {
            foreignKeyName: "lots_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lots_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lots_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      lot_balances: {
        Row: {
          available_qty: number | null
          base_unit: Database["public"]["Enums"]["base_unit"] | null
          category: string | null
          days_to_expiry: number | null
          expires_on: string | null
          expiry_status: string | null
          item_code: string | null
          item_id: string | null
          item_name_th: string | null
          last_movement_at: string | null
          location_code: string | null
          location_id: string | null
          location_name_th: string | null
          lot_code: string | null
          lot_id: string | null
          lot_policy: Database["public"]["Enums"]["lot_policy"] | null
          on_hand_qty: number | null
          qty_adjusted: number | null
          qty_received: number | null
          qty_restocked: number | null
          qty_transferred_in: number | null
          qty_transferred_out: number | null
          qty_used: number | null
          qty_wasted: number | null
          received_at: string | null
          reserved_qty: number | null
          site_code: string | null
          site_id: string | null
          site_name_th: string | null
          site_type: Database["public"]["Enums"]["site_type"] | null
          unit_cost_thb: number | null
          usable_qty: number | null
          value_thb: number | null
        }
        Relationships: [
          {
            foreignKeyName: "lots_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lots_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lots_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_balances: {
        Row: {
          available_qty: number | null
          base_unit: Database["public"]["Enums"]["base_unit"] | null
          category: string | null
          expired_qty: number | null
          item_code: string | null
          item_id: string | null
          item_name_th: string | null
          lot_count: number | null
          lot_policy: Database["public"]["Enums"]["lot_policy"] | null
          next_expires_on: string | null
          on_hand_qty: number | null
          qty_adjusted: number | null
          qty_received: number | null
          qty_restocked: number | null
          qty_transferred_in: number | null
          qty_transferred_out: number | null
          qty_used: number | null
          qty_wasted: number | null
          reorder_point: number | null
          reserved_qty: number | null
          site_code: string | null
          site_id: string | null
          site_name_th: string | null
          site_type: Database["public"]["Enums"]["site_type"] | null
          usable_qty: number | null
          value_thb: number | null
        }
        Relationships: [
          {
            foreignKeyName: "lots_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lots_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movement_history: {
        Row: {
          actor_id: string | null
          actor_name: string | null
          balance_after: number | null
          base_unit: Database["public"]["Enums"]["base_unit"] | null
          id: number | null
          item_id: string | null
          location_id: string | null
          lot_code: string | null
          lot_id: string | null
          movement_type: Database["public"]["Enums"]["movement_type"] | null
          note: string | null
          occurred_at: string | null
          qty: number | null
          reverses_id: number | null
          reverses_type: Database["public"]["Enums"]["movement_type"] | null
          site_id: string | null
          source_id: string | null
          source_type: string | null
          unit_cost_thb: number | null
          value_thb: number | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lot_balances"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "stock_movements_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_reverses_id_fkey"
            columns: ["reverses_id"]
            isOneToOne: false
            referencedRelation: "stock_movement_history"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_reverses_id_fkey"
            columns: ["reverses_id"]
            isOneToOne: false
            referencedRelation: "stock_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
      waste_record_details: {
        Row: {
          base_unit: Database["public"]["Enums"]["base_unit"] | null
          business_date: string | null
          category: string | null
          code: string | null
          entered_qty: number | null
          entered_unit: string | null
          evidence: string | null
          expires_on: string | null
          id: string | null
          item_code: string | null
          item_id: string | null
          item_name_th: string | null
          location_code: string | null
          location_id: string | null
          location_name_th: string | null
          lot_code: string | null
          lot_id: string | null
          movement_id: number | null
          qty: number | null
          reason: string | null
          recorded_at: string | null
          recorded_by: string | null
          recorded_by_name: string | null
          site_code: string | null
          site_id: string | null
          site_name_th: string | null
          site_type: Database["public"]["Enums"]["site_type"] | null
          source_id: string | null
          source_type: string | null
          unit_cost_thb: number | null
          value_thb: number | null
          waste_type: Database["public"]["Enums"]["waste_type"] | null
        }
        Relationships: [
          {
            foreignKeyName: "waste_records_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waste_records_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waste_records_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lot_balances"
            referencedColumns: ["lot_id"]
          },
          {
            foreignKeyName: "waste_records_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waste_records_movement_id_fkey"
            columns: ["movement_id"]
            isOneToOne: true
            referencedRelation: "stock_movement_history"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waste_records_movement_id_fkey"
            columns: ["movement_id"]
            isOneToOne: true
            referencedRelation: "stock_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waste_records_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "app_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waste_records_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "sites"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      adjust_stock: {
        Args: {
          p_idempotency_key: string
          p_lot_id: string
          p_qty: number
          p_reason: string
        }
        Returns: Json
      }
      approve_po: {
        Args: { p_note?: string; p_po_id: string }
        Returns: Database["public"]["Enums"]["po_status"]
      }
      create_app_user: {
        Args: {
          p_all_sites: boolean
          p_code: string
          p_email: string
          p_name_th: string
          p_reason: string
          p_roles: Database["public"]["Enums"]["app_role"][]
          p_site_ids: string[]
          p_user_id: string
        }
        Returns: undefined
      }
      create_item: {
        Args: {
          p_base_unit: Database["public"]["Enums"]["base_unit"]
          p_category: string
          p_code: string
          p_lot_policy: Database["public"]["Enums"]["lot_policy"]
          p_name_th: string
          p_reorder_point_branch: number
          p_reorder_point_central: number
          p_shelf_life_days: number
          p_storage: Database["public"]["Enums"]["storage_type"]
        }
        Returns: string
      }
      create_location: {
        Args: {
          p_code: string
          p_name_th: string
          p_reason: string
          p_site_id: string
        }
        Returns: string
      }
      create_recipe: {
        Args: { p_code: string; p_name_th: string }
        Returns: string
      }
      create_recipe_version: {
        Args: {
          p_change_reason?: string
          p_effective_from: string
          p_ingredients: Json
          p_recipe_id: string
        }
        Returns: string
      }
      create_site: {
        Args: {
          p_code: string
          p_is_pilot: boolean
          p_name_th: string
          p_reason: string
          p_timezone: string
          p_type: Database["public"]["Enums"]["site_type"]
        }
        Returns: string
      }
      delete_item_unit: {
        Args: { p_item_id: string; p_reason?: string; p_unit: string }
        Returns: undefined
      }
      delete_location: {
        Args: { p_location_id: string; p_reason: string }
        Returns: undefined
      }
      delete_recipe_option: {
        Args: { p_option_id: string; p_reason?: string }
        Returns: undefined
      }
      delete_site: {
        Args: { p_reason: string; p_site_id: string }
        Returns: undefined
      }
      delete_supplier_price: {
        Args: { p_price_id: string; p_reason?: string }
        Returns: undefined
      }
      explode_menu: {
        Args: {
          p_at?: string
          p_menu_code: string
          p_option_codes?: string[]
          p_qty?: number
        }
        Returns: {
          base_unit: Database["public"]["Enums"]["base_unit"]
          item_code: string
          item_id: string
          qty: number
          recipe_code: string
          recipe_id: string
          recipe_version_id: string
          version: number
        }[]
      }
      map_menu: {
        Args: {
          p_pos_menu_code: string
          p_reason?: string
          p_recipe_id: string
        }
        Returns: string
      }
      po_actor_names: {
        Args: never
        Returns: {
          name_th: string
          user_id: string
        }[]
      }
      post_opening_balance: {
        Args: {
          p_expires_on: string
          p_idempotency_key: string
          p_item_id: string
          p_location_id: string
          p_lot_code: string
          p_qty: number
          p_received_at: string
          p_unit_cost_thb: number
        }
        Returns: Json
      }
      record_waste: {
        Args: {
          p_evidence?: string
          p_idempotency_key: string
          p_lot_id: string
          p_qty: number
          p_reason: string
          p_unit?: string
          p_waste_type: Database["public"]["Enums"]["waste_type"]
        }
        Returns: Json
      }
      reject_po: {
        Args: { p_po_id: string; p_reason: string }
        Returns: Database["public"]["Enums"]["po_status"]
      }
      save_item_unit: {
        Args: {
          p_item_id: string
          p_reason?: string
          p_to_base: number
          p_unit: string
        }
        Returns: string
      }
      save_po: {
        Args: {
          p_expected_on: string
          p_lines: Json
          p_po_id: string
          p_reason: string
          p_site_id: string
          p_supplier_id: string
        }
        Returns: string
      }
      save_pos_menu: {
        Args: {
          p_name_th: string
          p_pos_menu_code: string
          p_price_thb: number
          p_reason?: string
          p_recipe_id: string
        }
        Returns: string
      }
      save_recipe_option: {
        Args: {
          p_adjustments: Json
          p_name_th: string
          p_pos_option_code: string
          p_price_thb: number
          p_reason?: string
          p_recipe_id: string
        }
        Returns: string
      }
      save_supplier: {
        Args: {
          p_code: string
          p_contact: string
          p_is_active?: boolean
          p_lead_time_days: number
          p_name_th: string
          p_reason?: string
          p_supplier_id: string
        }
        Returns: string
      }
      save_supplier_price: {
        Args: {
          p_item_id: string
          p_min_order_qty?: number
          p_price_thb: number
          p_purchase_unit: string
          p_reason?: string
          p_supplier_id: string
        }
        Returns: string
      }
      send_po: {
        Args: { p_po_id: string }
        Returns: Database["public"]["Enums"]["po_status"]
      }
      submit_po: {
        Args: { p_po_id: string }
        Returns: Database["public"]["Enums"]["po_status"]
      }
      to_base: {
        Args: { p_item_id: string; p_qty: number; p_unit: string }
        Returns: number
      }
      update_app_user: {
        Args: {
          p_all_sites: boolean
          p_is_active: boolean
          p_name_th: string
          p_reason: string
          p_roles: Database["public"]["Enums"]["app_role"][]
          p_site_ids: string[]
          p_user_id: string
        }
        Returns: undefined
      }
      update_item: {
        Args: {
          p_category: string
          p_is_active: boolean
          p_item_id: string
          p_lot_policy: Database["public"]["Enums"]["lot_policy"]
          p_name_th: string
          p_reason?: string
          p_reorder_point_branch: number
          p_reorder_point_central: number
          p_shelf_life_days: number
          p_storage: Database["public"]["Enums"]["storage_type"]
        }
        Returns: undefined
      }
      update_location: {
        Args: {
          p_is_active: boolean
          p_location_id: string
          p_name_th: string
          p_reason: string
        }
        Returns: undefined
      }
      update_purchasing_settings: {
        Args: {
          p_allow_branch_po: boolean
          p_reason: string
          p_separation_of_duties: boolean
        }
        Returns: undefined
      }
      update_recipe: {
        Args: { p_name_th: string; p_reason?: string; p_recipe_id: string }
        Returns: undefined
      }
      update_recipe_version: {
        Args: {
          p_change_reason?: string
          p_effective_from: string
          p_ingredients: Json
          p_version_id: string
        }
        Returns: undefined
      }
      update_site: {
        Args: {
          p_is_active: boolean
          p_is_pilot: boolean
          p_name_th: string
          p_reason: string
          p_site_id: string
          p_timezone: string
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role:
        | "admin"
        | "purchasing_manager"
        | "approver"
        | "warehouse_staff"
        | "branch_manager"
        | "branch_staff"
        | "executive"
      base_unit: "g" | "ml" | "pc"
      lot_policy: "FEFO" | "FIFO"
      movement_type:
        | "opening_balance"
        | "receipt"
        | "transfer_out"
        | "transfer_in"
        | "sale"
        | "waste"
        | "restock_inspected"
        | "count_adjustment"
        | "adjustment"
        | "reversal"
      po_status:
        | "draft"
        | "pending_approval"
        | "approved"
        | "rejected"
        | "sent"
        | "partially_received"
        | "received"
        | "cancelled"
      recipe_adjustment_type: "add" | "remove" | "replace"
      site_type: "central" | "branch"
      storage_type: "cold" | "frozen" | "dry"
      waste_type:
        | "expired"
        | "damaged"
        | "spoiled"
        | "prep_loss"
        | "customer_return"
        | "other"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: [
        "admin",
        "purchasing_manager",
        "approver",
        "warehouse_staff",
        "branch_manager",
        "branch_staff",
        "executive",
      ],
      base_unit: ["g", "ml", "pc"],
      lot_policy: ["FEFO", "FIFO"],
      movement_type: [
        "opening_balance",
        "receipt",
        "transfer_out",
        "transfer_in",
        "sale",
        "waste",
        "restock_inspected",
        "count_adjustment",
        "adjustment",
        "reversal",
      ],
      po_status: [
        "draft",
        "pending_approval",
        "approved",
        "rejected",
        "sent",
        "partially_received",
        "received",
        "cancelled",
      ],
      recipe_adjustment_type: ["add", "remove", "replace"],
      site_type: ["central", "branch"],
      storage_type: ["cold", "frozen", "dry"],
      waste_type: [
        "expired",
        "damaged",
        "spoiled",
        "prep_loss",
        "customer_return",
        "other",
      ],
    },
  },
} as const

