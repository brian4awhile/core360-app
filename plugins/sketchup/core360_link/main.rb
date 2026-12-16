# CORE360 Link: tag groups/components with a CORE360 product ID and CORE
# division, then export a takeoff CSV (areas in square feet, counts in each)
# that the CORE360 app can read. Works offline; sends nothing anywhere.
require 'sketchup.rb'
require 'csv'

module Senergy360
  module Core360Link
    DICT = 'core360'.freeze
    SQIN_PER_SQFT = 144.0

    def self.tag_selection
      model = Sketchup.active_model
      targets = model.selection.select { |e| e.is_a?(Sketchup::Group) || e.is_a?(Sketchup::ComponentInstance) }
      if targets.empty?
        UI.messagebox('Select one or more groups or components first.')
        return
      end
      first = targets.first
      defaults = [first.get_attribute(DICT, 'product_id', ''), first.get_attribute(DICT, 'core_division', '')]
      input = UI.inputbox(['CORE360 product ID (e.g. P0745)', 'CORE division (e.g. 03.02)'], defaults, 'Tag with CORE360')
      return unless input
      product_id, division = input.map { |v| v.to_s.strip }
      model.start_operation('Tag with CORE360', true)
      targets.each do |e|
        e.set_attribute(DICT, 'product_id', product_id)
        e.set_attribute(DICT, 'core_division', division)
      end
      model.commit_operation
      Sketchup.status_text = "CORE360: tagged #{targets.length} item(s) as #{product_id}"
    end

    # Walks the model. Faces add area to a row keyed by the nearest tagged
    # parent (product ID), the face's material (or the parent's) and its tag.
    # Each tagged or untagged group/component instance adds 1 to a count row.
    def self.collect(entities, transform, ctx, rows)
      entities.each do |e|
        case e
        when Sketchup::Face
          material = (e.material && e.material.display_name) || ctx[:material] || ''
          key = [ctx[:product_id], ctx[:division], ctx[:item], 'area', material, e.layer.name]
          rows[key] = (rows[key] || 0.0) + e.area(transform) / SQIN_PER_SQFT
        when Sketchup::Group, Sketchup::ComponentInstance
          next unless e.visible? && e.layer.visible?
          pid = e.get_attribute(DICT, 'product_id', '').to_s
          inner = ctx.dup
          name = e.definition.name
          if !pid.empty?
            inner[:product_id] = pid
            inner[:division] = e.get_attribute(DICT, 'core_division', '').to_s
            inner[:item] = name
          end
          inner[:material] = e.material.display_name if e.material
          ckey = [inner[:product_id], inner[:division], name, 'count', '', e.layer.name]
          rows[ckey] = (rows[ckey] || 0) + 1
          collect(e.definition.entities, transform * e.transformation, inner, rows)
        end
      end
    end

    def self.export_takeoff
      model = Sketchup.active_model
      default = (model.title.empty? ? 'model' : model.title) + ' - CORE360 takeoff.csv'
      path = UI.savepanel('Save CORE360 takeoff', '', default)
      return unless path
      path += '.csv' unless path.downcase.end_with?('.csv')
      rows = {}
      ctx = { product_id: '', division: '', item: '', material: nil }
      collect(model.entities, Geom::Transformation.new, ctx, rows)
      CSV.open(path, 'w') do |csv|
        csv << %w[product_id core_division item measure quantity unit material sketchup_tag]
        rows.sort_by { |k, _| k.map(&:to_s) }.each do |(pid, div, item, measure, material, tag), qty|
          if measure == 'area'
            csv << [pid, div, item, 'area', qty.round(2), 'SF', material, tag]
          else
            csv << [pid, div, item, 'count', qty, 'EA', material, tag]
          end
        end
      end
      UI.messagebox("CORE360 takeoff saved:\n#{path}\n\n#{rows.length} rows.")
    end

    unless file_loaded?(__FILE__)
      menu = UI.menu('Extensions').add_submenu('CORE360 Link')
      menu.add_item('Tag selection with CORE360 product ID...') { tag_selection }
      menu.add_item('Export CORE360 takeoff (CSV)...') { export_takeoff }
      file_loaded(__FILE__)
    end
  end
end
